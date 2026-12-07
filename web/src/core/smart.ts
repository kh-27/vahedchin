/** FR-78: choose courses from the report's eligible pool, maximize credits, then quality. */
import { generate, type GenerateInput } from "./generate";

export const SMART_MAX_NODES = 2_000_000;
export function generateSmart(input: GenerateInput) {
  return generate({
    ...input,
    courses: input.courses.map(course => ({...course, required: !!course.locked})),
    maximizeUnits: true,
    maxNodes: input.maxNodes ?? SMART_MAX_NODES,
  });
}
