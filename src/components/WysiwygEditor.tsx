"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ContentState, EditorState, convertToRaw } from "draft-js";
import draftToHtml from "draftjs-to-html";
import htmlToDraft from "html-to-draftjs";
import { uploadProductImageAction } from "@/app/actions/product";
import "react-draft-wysiwyg/dist/react-draft-wysiwyg.css";

const Editor = dynamic(
  () => import("react-draft-wysiwyg").then((mod) => mod.Editor),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-400">
        Memuat editor WYSIWYG...
      </div>
    ),
  }
);

interface WysiwygEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

function createEditorStateFromHtml(html: string): EditorState {
  if (!html || !html.trim()) {
    return EditorState.createEmpty();
  }
  const blocksFromHtml = htmlToDraft(html);
  if (!blocksFromHtml) {
    return EditorState.createEmpty();
  }
  const { contentBlocks, entityMap } = blocksFromHtml;
  const contentState = ContentState.createFromBlockArray(
    contentBlocks,
    entityMap
  );
  return EditorState.createWithContent(contentState);
}

export default function WysiwygEditor({
  value,
  onChange,
  placeholder = "Tulis konten detail iklan di sini...",
}: WysiwygEditorProps) {
  const [editorState, setEditorState] = useState<EditorState>(() =>
    createEditorStateFromHtml(value)
  );
  const lastEmittedHtmlRef = useRef<string>(value || "");

  // Sinkronkan ulang jika `value` berubah dari luar (mis. saat buka item edit berbeda)
  useEffect(() => {
    if (value !== lastEmittedHtmlRef.current) {
      lastEmittedHtmlRef.current = value || "";
      setEditorState(createEditorStateFromHtml(value || ""));
    }
  }, [value]);

  const handleEditorStateChange = (nextState: EditorState) => {
    setEditorState(nextState);
    const rawContent = convertToRaw(nextState.getCurrentContent());
    const html = draftToHtml(rawContent);
    const normalized = html.trim() === "<p></p>" ? "" : html;
    lastEmittedHtmlRef.current = normalized;
    onChange(normalized);
  };

  const uploadImageCallback = async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    const res = await uploadProductImageAction(formData);
    if (!res.success || !res.data?.url) {
      throw new Error(res.error || "Gagal mengunggah gambar ke editor.");
    }

    return { data: { link: res.data.url } };
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xs">
      <Editor
        editorState={editorState}
        onEditorStateChange={handleEditorStateChange}
        placeholder={placeholder}
        wrapperClassName="w-full"
        toolbarClassName="!rounded-t-xl !border-x-0 !border-t-0 !border-b !border-slate-200 !bg-slate-50/80 !mb-0 !px-2 !py-1.5"
        editorClassName="min-h-[240px] max-h-[420px] overflow-y-auto px-4 py-3 text-sm leading-relaxed text-slate-800"
        toolbar={{
          options: ["inline", "blockType", "list", "link", "image", "history"],
          inline: {
            options: ["bold", "italic", "underline", "strikethrough"],
          },
          blockType: {
            inDropdown: true,
            options: ["Normal", "H1", "H2", "H3", "Blockquote"],
          },
          list: {
            options: ["unordered", "ordered"],
          },
          link: {
            inDropdown: false,
            defaultTargetOption: "_blank",
          },
          image: {
            uploadCallback: uploadImageCallback,
            previewImage: true,
            inputAccept: "image/jpeg,image/png,image/webp,image/gif",
            alt: { present: true, mandatory: false },
          },
        }}
      />
    </div>
  );
}
