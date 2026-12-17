import React from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Italic, List, ListOrdered, Strikethrough, Undo, Redo } from 'lucide-react';
import { cn } from '@/lib/utils';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  className?: string;
  disabled?: boolean;
  'aria-invalid'?: boolean | 'true' | 'false';
  'aria-describedby'?: string;
  id?: string;
  placeholder?: string;
}

const ToolbarBtn: React.FC<{
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}> = ({ onClick, active, disabled, title, children }) => (
  <button
    type="button"
    onMouseDown={(e) => { e.preventDefault(); onClick(); }}
    title={title}
    aria-pressed={active}
    disabled={disabled}
    className={cn(
      'p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors',
      active && 'bg-slate-200 text-slate-900',
    )}
  >
    {children}
  </button>
);

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  className,
  disabled,
  id,
  placeholder,
  ...rest
}) => {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, codeBlock: false, code: false, blockquote: false, horizontalRule: false }),
      Link.configure({ openOnClick: false, autolink: true }),
      Placeholder.configure({ placeholder: placeholder ?? '' }),
    ],
    content: value,
    editable: !disabled,
    onUpdate({ editor: e }) {
      if (suppressUpdate.current) return;
      const html = e.isEmpty ? '' : e.getHTML();
      onChange(html);
    },
  });

  const suppressUpdate = React.useRef(false);

  React.useEffect(() => {
    if (!editor) return;
    // Sync the editor when the value is changed externally (e.g., discard changes, server reload).
    // suppressUpdate prevents the resulting onUpdate from re-emitting the HTML.
    suppressUpdate.current = true;
    editor.commands.setContent(value ?? '', false);
    suppressUpdate.current = false;
  }, [value, editor]);

  React.useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  const iconSz = 'w-4 h-4';

  return (
    <div
      className={cn(
        'rounded-xl border border-slate-200 bg-slate-50 overflow-hidden focus-within:ring-2 focus-within:ring-ring/50',
        rest['aria-invalid'] && 'border-red-400',
        disabled && 'opacity-50 pointer-events-none',
        className,
      )}
    >
      {/* Hidden textarea: label association, test access via getByLabelText, and fireEvent.change support */}
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={rest['aria-invalid']}
        aria-describedby={rest['aria-describedby']}
        className="sr-only"
        tabIndex={-1}
        readOnly={!editor}
      />
      {editor && (
        <>
          <div className="flex flex-wrap gap-0.5 border-b border-slate-200 bg-white px-2 py-1.5">
            <ToolbarBtn title="Negrito" onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')}>
              <Bold className={iconSz} aria-hidden />
            </ToolbarBtn>
            <ToolbarBtn title="Itálico" onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')}>
              <Italic className={iconSz} aria-hidden />
            </ToolbarBtn>
            <ToolbarBtn title="Tachado" onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')}>
              <Strikethrough className={iconSz} aria-hidden />
            </ToolbarBtn>
            <span className="w-px bg-slate-200 mx-1 self-stretch" aria-hidden />
            <ToolbarBtn title="Lista com marcadores" onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')}>
              <List className={iconSz} aria-hidden />
            </ToolbarBtn>
            <ToolbarBtn title="Lista numerada" onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')}>
              <ListOrdered className={iconSz} aria-hidden />
            </ToolbarBtn>
            <span className="w-px bg-slate-200 mx-1 self-stretch" aria-hidden />
            <ToolbarBtn title="Desfazer" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}>
              <Undo className={iconSz} aria-hidden />
            </ToolbarBtn>
            <ToolbarBtn title="Refazer" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}>
              <Redo className={iconSz} aria-hidden />
            </ToolbarBtn>
          </div>
          <EditorContent
            editor={editor}
            className="rte-content px-3 py-2 min-h-[120px] focus:outline-none text-sm text-slate-900"
          />
        </>
      )}
    </div>
  );
};
