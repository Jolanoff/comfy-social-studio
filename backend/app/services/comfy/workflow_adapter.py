from copy import deepcopy


class WorkflowAdapter:
    POSITIVE_NODE_TITLE = "POSITIVE"
    NEGATIVE_NODE_TITLE = "NEGATIVE"
    WIDTH_NODE_TITLE = "WIDTH"
    HEIGHT_NODE_TITLE = "HEIGHT"

    def normalize_for_api(self, workflow: dict) -> dict:
        if isinstance(workflow, dict) and "nodes" in workflow:
            return self._graph_to_prompt_api(workflow)
        return workflow

    def inject_prompt(
        self,
        workflow: dict,
        positive_prompt: str,
        negative_prompt: str | None = None,
        *,
        width: int | None = None,
        height: int | None = None,
        cfg: float | None = None,
        seed: int | None = None,
    ) -> dict:
        if isinstance(workflow, dict) and "nodes" in workflow:
            updated = deepcopy(workflow)
            conditioning_roles = self._classify_cliptextencode_roles(updated)

            for node in updated.get("nodes", []):
                if node.get("type") != "CLIPTextEncode":
                    continue
                widgets = node.get("widgets_values") or []
                if not widgets:
                    continue
                role = conditioning_roles.get(node.get("id"))
                if role == "positive":
                    widgets[0] = positive_prompt
                elif role == "negative" and negative_prompt:
                    widgets[0] = negative_prompt

            for node in updated.get("nodes", []):
                node_type = node.get("type")
                title = (node.get("title") or "").upper()
                widgets = node.get("widgets_values") or []
                if node_type == "ImpactWildcardEncode" and title == self.POSITIVE_NODE_TITLE and len(widgets) > 1:
                    widgets[1] = positive_prompt
                elif node_type == "ImpactWildcardEncode" and title == self.NEGATIVE_NODE_TITLE and len(widgets) > 1 and negative_prompt:
                    widgets[1] = negative_prompt
                elif node_type in {"easy int", "PrimitiveInt", "EmptyLatentImage"}:
                    if title == self.WIDTH_NODE_TITLE:
                        self._set_primary_widget_value(node, width)
                    elif title == self.HEIGHT_NODE_TITLE:
                        self._set_primary_widget_value(node, height)
                    elif node_type == "EmptyLatentImage":
                        self._set_widget_value(node, "width", width)
                        self._set_widget_value(node, "height", height)
                elif node_type == "KSampler":
                    self._set_widget_value(node, "cfg", cfg)
                    self._set_widget_value(node, "seed", seed)
            return updated
        updated = deepcopy(workflow)
        for node_id, node in updated.items():
            inputs = node.get("inputs", {})
            title = ((node.get("_meta") or {}).get("title") or "").upper()
            class_type = node.get("class_type")

            if class_type == "ImpactWildcardEncode" and title == self.POSITIVE_NODE_TITLE:
                if positive_prompt:
                    inputs["wildcard_text"] = positive_prompt
                    inputs["populated_text"] = positive_prompt
                    inputs["mode"] = "populate"
            elif class_type == "ImpactWildcardEncode" and title == self.NEGATIVE_NODE_TITLE:
                if negative_prompt:
                    inputs["wildcard_text"] = negative_prompt
                    inputs["populated_text"] = negative_prompt
                    inputs["mode"] = "populate"
            elif class_type in {"easy int", "PrimitiveInt"}:
                if title == self.WIDTH_NODE_TITLE and width is not None:
                    inputs["value"] = width
                elif title == self.HEIGHT_NODE_TITLE and height is not None:
                    inputs["value"] = height
            elif class_type == "EmptyLatentImage":
                if width is not None:
                    inputs["width"] = width
                if height is not None:
                    inputs["height"] = height
            elif class_type == "easy hiresFix":
                if width is not None:
                    inputs["width"] = width
                if height is not None:
                    inputs["height"] = height
            elif class_type == "KSampler":
                if cfg is not None:
                    inputs["cfg"] = cfg
                if seed is not None:
                    inputs["seed"] = seed
            elif "text" in inputs:
                inputs["text"] = positive_prompt
        return updated

    def _graph_to_prompt_api(self, workflow: dict) -> dict:
        prompt = {}
        for node in workflow.get("nodes", []):
            node_id = str(node["id"])
            inputs = {}
            for input_def in node.get("inputs", []):
                name = input_def.get("name")
                link_id = input_def.get("link")
                widget = input_def.get("widget")
                if link_id is not None:
                    origin = self._find_origin_node(workflow.get("links", []), link_id)
                    if origin is not None:
                        inputs[name] = [str(origin[0]), origin[1]]
                elif widget and "name" in widget:
                    widget_name = widget["name"]
                    value = self._extract_widget_value(node, widget_name)
                    if value is not None:
                        inputs[name] = value
            prompt[node_id] = {
                "class_type": node["type"],
                "inputs": inputs,
            }
        return prompt

    def _find_origin_node(self, links: list, link_id: int):
        for link in links:
            if link[0] == link_id:
                return link[1], link[2]
        return None

    def _classify_cliptextencode_roles(self, workflow: dict) -> dict[int, str]:
        links = {link[0]: link for link in workflow.get("links", [])}
        roles: dict[int, str] = {}

        for node in workflow.get("nodes", []):
            if node.get("type") != "KSampler":
                continue
            for input_def in node.get("inputs", []):
                if input_def.get("name") not in {"positive", "negative"}:
                    continue
                link_id = input_def.get("link")
                if link_id is None or link_id not in links:
                    continue
                origin_node_id = links[link_id][1]
                roles[origin_node_id] = input_def["name"]

        return roles

    def _extract_widget_value(self, node: dict, widget_name: str):
        widgets = node.get("widgets_values") or []

        if node.get("type") == "KSampler":
            mapping = {
                "seed": 0,
                "steps": 2,
                "cfg": 3,
                "sampler_name": 4,
                "scheduler": 5,
                "denoise": 6,
            }
            idx = mapping.get(widget_name)
            if idx is not None and idx < len(widgets):
                return widgets[idx]
            return None

        input_names = [i.get("name") for i in node.get("inputs", []) if i.get("widget")]
        for idx, name in enumerate(input_names):
            if name == widget_name and idx < len(widgets):
                return widgets[idx]
        return None

    def _set_widget_value(self, node: dict, widget_name: str, value):
        if value is None:
            return

        widgets = node.get("widgets_values") or []
        if node.get("type") == "KSampler":
            mapping = {
                "seed": 0,
                "steps": 2,
                "cfg": 3,
                "sampler_name": 4,
                "scheduler": 5,
                "denoise": 6,
            }
            idx = mapping.get(widget_name)
            if idx is not None and idx < len(widgets):
                widgets[idx] = value
            return

        input_names = [i.get("name") for i in node.get("inputs", []) if i.get("widget")]
        for idx, name in enumerate(input_names):
            if name == widget_name and idx < len(widgets):
                widgets[idx] = value
                return

    def _set_primary_widget_value(self, node: dict, value):
        if value is None:
            return
        widgets = node.get("widgets_values") or []
        if widgets:
            widgets[0] = value
