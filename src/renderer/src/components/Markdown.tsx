import ReactMarkdown from 'react-markdown'
import rehypeSanitize from 'rehype-sanitize'
import { externalLink } from '@/lib/links'
import { run } from '@/lib/state'

/** Notes. HTML inside them is shown as text, images are not loaded, links open in the browser. */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="notes max-w-[68ch] leading-7 wrap-anywhere text-text select-text">
      <ReactMarkdown
        rehypePlugins={[rehypeSanitize]}
        disallowedElements={['img', 'input']}
        components={{
          a: ({ href, children }) => {
            const url = externalLink(href)
            return url === null ? (
              <span>{children}</span>
            ) : (
              <a
                href={url}
                className="underline decoration-control underline-offset-4 hover:decoration-ink"
                onClick={(event) => {
                  event.preventDefault()
                  void run({ type: 'link/open', url })
                }}
              >
                {children}
              </a>
            )
          }
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}
