import {test,expect} from "vitest";
import {group,session} from "../core/test-utils";
import {sessionLocation} from "./sessionLocation";

test("room comes only from the actual session's explicitly labelled place",()=>{
 const g=group("1234567_12");
 const location=(place:string)=>sessionLocation(g,session(0,"09:00","10:00",{place}));
 expect(location("ساختمان مهندسی کلاس 204")).toEqual({place:"ساختمان مهندسی",room:"شماره کلاس ۲۰۴"});
 expect(location("انرژی 206").room).toContain("ثبت نشده");
 expect(location("").place).toBe("ثبت نشده");
 expect(location("مجازی").room).toBe("");
});
