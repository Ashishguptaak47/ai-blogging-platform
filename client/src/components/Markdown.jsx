import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Renders Markdown safely. react-markdown builds React elements instead of
 * using dangerouslySetInnerHTML, and raw HTML in the Markdown is ignored by
 * default, so user/AI content cannot inject <script> tags (XSS).
 */
export default function Markdown({ children }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]} // tables, task lists, strikethrough, autolinks
        components={{
          a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
        }}
      >
        {children || ''}
      </ReactMarkdown>
    </div>
  );
}
