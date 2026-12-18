import { relative } from 'node:path'
import allowed from './allowed-comments.json' with { type: 'json' }

const noComments = {
  meta: {
    type: 'suggestion',
    messages: {
      comment: 'Say it in names and types. Only a fact this repo cannot change may stay as a comment, listed in lint/allowed-comments.json.',
      unused: 'lint/allowed-comments.json lists "{{text}}" for this file, but the file has no such comment. Remove the entry.',
    },
    schema: [],
  },
  create(context) {
    return {
      Program(node) {
        const listed = allowed[relative(context.cwd, context.filename)] ?? []
        const found = new Set()
        for (const comment of context.sourceCode.getAllComments()) {
          const text = comment.value.trim()
          if (listed.includes(text)) found.add(text)
          else context.report({ loc: comment.loc, messageId: 'comment' })
        }
        for (const text of listed) {
          if (!found.has(text)) context.report({ node, messageId: 'unused', data: { text } })
        }
      },
    }
  },
}

export default {
  meta: { name: 'jisui' },
  rules: { 'no-comments': noComments },
}
