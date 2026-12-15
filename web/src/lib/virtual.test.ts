import { test, expect } from "vitest";
import { group, session } from "../core/test-utils";
import { findConflicts } from "../core/conflict";
import { virtual } from "./virtual";

test("FR-83: location is session-specific, independent of title and conflict checks",()=>{
  const online=session(0,"09:00","10:00",{place:"کلاسهای مجازی(سامانه امید)"});
  const room=session(1,"09:00","10:00",{place:"اتاق ۲"});
  const a=group("1234567_01",[online,room]);
  const b=group("7654321_02",[session(0,"09:30","11:30")],[],{name:"واقعیت مجازی"});
  expect(virtual(a)).toBe(true);
  expect(virtual(a,room)).toBe(false);
  expect(virtual(b)).toBe(false);
  expect(virtual({...b,notes:"غیرحضوری"})).toBe(true);
  expect(virtual({...b,notes:"این کلاس مجازی نیست"})).toBe(false);
  expect(findConflicts([a,b]).conflicts).toHaveLength(1);
});
