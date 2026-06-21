# sync-on-edit hook

- **Event**: `after_tool_call`
- **Filter**: write/edit tool calls on `.html` / `.md` files in the project directory
- **Action**: Notify Server to push `html:updated` or `markdown:updated` to WebView
