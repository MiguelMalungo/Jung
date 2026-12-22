// The request shapes are checked here without calling the model: every schema must
// convert to the JSON Schema that structured outputs accept.
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { describe, expect, it } from 'vitest';
import { BriefSchema, ConsolidationSchema, FeedbackSchema, ProfileSchema, QuestionSchema, RitualSchema } from './schemas';

const all = { QuestionSchema, ProfileSchema, RitualSchema, ConsolidationSchema, BriefSchema, FeedbackSchema };

function walk(node: unknown, visit: (o: Record<string, unknown>) => void): void {
  if (Array.isArray(node)) node.forEach((n) => walk(n, visit));
  else if (node && typeof node === 'object') {
    visit(node as Record<string, unknown>);
    Object.values(node).forEach((n) => walk(n, visit));
  }
}

describe('structured output schemas', () => {
  for (const [name, schema] of Object.entries(all)) {
    it(`${name} converts to a strict JSON Schema`, () => {
      const format = zodOutputFormat(schema);
      expect(format.type).toBe('json_schema');
      const json = format.schema as Record<string, unknown>;
      expect(json.type).toBe('object');
      // Structured outputs require every object to be closed and to list all its properties.
      walk(json, (o) => {
        if (o.type === 'object' && o.properties) {
          expect(o.additionalProperties, name).toBe(false);
          expect([...(o.required as string[])].sort(), name).toEqual(Object.keys(o.properties as object).sort());
        }
      });
    });
  }
});
