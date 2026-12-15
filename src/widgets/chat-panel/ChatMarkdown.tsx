import React from 'react';
import {
  type InlineToken,
  type MarkdownBlock,
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from './markdownParser';

interface ChatMarkdownProps {
  text: string;
  isError?: boolean;
}

function renderInlineTokens(tokens: InlineToken[], keyPrefix: string) {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case 'bold':
        return (
          <strong key={key} className="font-semibold">
            {token.text}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic">
            {token.text}
          </em>
        );
      case 'code':
        return (
          <code
            key={key}
            className="rounded-sm bg-sidebar px-1.5 py-0.5 font-mono text-[12.5px] text-ink"
          >
            {token.text}
          </code>
        );
      case 'link':
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-orange underline decoration-orange/40 underline-offset-2 transition-colors hover:decoration-orange break-all"
          >
            {token.label}
          </a>
        );
      default:
        return <React.Fragment key={key}>{token.text}</React.Fragment>;
    }
  });
}

function renderLines(lines: string[], keyPrefix: string) {
  return lines.map((line, idx) => (
    <React.Fragment key={`${keyPrefix}-line-${idx}`}>
      {idx > 0 && <br />}
      {renderInlineTokens(parseInlineMarkdown(line), `${keyPrefix}-l${idx}`)}
    </React.Fragment>
  ));
}

function renderBlock(block: MarkdownBlock, idx: number) {
  const key = `md-block-${idx}`;

  switch (block.type) {
    case 'heading': {
      const headingClass =
        block.level <= 2
          ? 'text-[15px] font-bold tracking-[-0.01em] text-ink pt-1'
          : 'text-[14px] font-bold tracking-[-0.01em] text-ink pt-0.5';
      return (
        <p key={key} className={headingClass}>
          {renderLines(block.lines, key)}
        </p>
      );
    }

    case 'paragraph':
      return (
        <p key={key} className="m-0">
          {renderLines(block.lines, key)}
        </p>
      );

    case 'ul':
      return (
        <ul key={key} className="my-0 list-disc space-y-1 pl-5">
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`} className="pl-0.5">
              {renderInlineTokens(
                parseInlineMarkdown(item),
                `${key}-li-${itemIdx}`
              )}
            </li>
          ))}
        </ul>
      );

    case 'ol':
      return (
        <ol key={key} className="my-0 list-decimal space-y-1 pl-5">
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`} className="pl-0.5">
              {renderInlineTokens(
                parseInlineMarkdown(item),
                `${key}-li-${itemIdx}`
              )}
            </li>
          ))}
        </ol>
      );

    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="my-0 border-l-2 border-orange/60 bg-sidebar/70 py-1.5 pl-3 pr-2.5 text-[13.5px] text-[#444]"
        >
          {renderLines(block.lines, key)}
        </blockquote>
      );

    case 'code':
      return (
        <pre
          key={key}
          className="my-0 overflow-x-auto rounded-lg bg-sidebar px-3.5 py-2.5 font-mono text-[12.5px] leading-[1.55] text-ink"
        >
          <code>{block.content}</code>
        </pre>
      );

    case 'table':
      return (
        <div key={key} className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-sidebar/80">
                {block.headers.map((cell, cIdx) => (
                  <th
                    key={`${key}-th-${cIdx}`}
                    className="px-2.5 py-1.5 font-semibold text-ink whitespace-nowrap"
                  >
                    {renderInlineTokens(
                      parseInlineMarkdown(cell),
                      `${key}-th-${cIdx}`
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr
                  key={`${key}-tr-${rIdx}`}
                  className="border-b border-line last:border-b-0"
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={`${key}-td-${rIdx}-${cIdx}`}
                      className="px-2.5 py-1.5 align-top text-[#444]"
                    >
                      {renderInlineTokens(
                        parseInlineMarkdown(cell),
                        `${key}-td-${rIdx}-${cIdx}`
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case 'hr':
      return <hr key={key} className="my-1 border-0 border-t border-line" />;

    default:
      return null;
  }
}

export const ChatMarkdown: React.FC<ChatMarkdownProps> = ({
  text,
  isError = false,
}) => {
  const blocks = parseMarkdownBlocks(text);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div
      className={`space-y-2.5 text-[14px] leading-[1.68] break-keep ${
        isError ? 'text-[#991b1b]' : 'text-ink'
      }`}
    >
      {blocks.map(renderBlock)}
    </div>
  );
};
