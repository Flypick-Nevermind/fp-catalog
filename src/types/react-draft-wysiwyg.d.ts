declare module "react-draft-wysiwyg" {
  import type { ComponentType } from "react";
  import type { EditorState } from "draft-js";

  export interface EditorProps {
    editorState?: EditorState;
    onEditorStateChange?: (editorState: EditorState) => void;
    placeholder?: string;
    wrapperClassName?: string;
    toolbarClassName?: string;
    editorClassName?: string;
    toolbar?: Record<string, unknown>;
    readOnly?: boolean;
  }

  export const Editor: ComponentType<EditorProps>;
}
