import {describe,it,expect} from "vitest";
import {displayScore,scoreBand,scoreLabel} from "./scorePresentation";
describe("FR-77: consistent score presentation",()=>{
 it.each([[1,"poor"],[2.9,"poor"],[3,"weak"],[4.9,"weak"],[5,"average"],[6.9,"average"],[7,"good"],[8.9,"good"],[9,"excellent"],[10,"excellent"]] as const)("assigns %s to the correct color band",(score,band)=>expect(scoreBand(score)).toBe(band));
 it("does not round an imperfect score up to a perfect 10",()=>{
  expect(displayScore(9.99)).toBe(9.9);
  expect(displayScore(10)).toBe(10);
  expect(scoreLabel(10)).toBe("عالی‌ترین تطابق");
  expect(displayScore(8.24)).toBe(8.2);
 });
});
