import { tr } from "./i18n";
import type { Criterion } from "../core/score";

export function displayScore(score: number): number {
  return score >= 10 - 1e-10 ? 10 : Math.max(1,Math.min(9.9,Math.round(score*10)/10));
}
export function scoreBand(score: number): string {
  const value=displayScore(score);
  return value>=9 ? "excellent" : value>=7 ? "good" : value>=5 ? "average" : value>=3 ? "weak" : "poor";
}
export function scoreLabel(score: number): string {
  const labels=[tr("نامناسب","Unsuitable","غير مناسب"),tr("بسیار ضعیف","Very weak","ضعيف جداً"),tr("ضعیف","Weak","ضعيف"),tr("نسبتاً ضعیف","Somewhat weak","ضعيف نسبياً"),tr("متوسط","Average","متوسط"),tr("نسبتاً خوب","Fairly good","جيد نسبياً"),tr("خوب","Good","جيد"),tr("خیلی خوب","Very good","جيد جداً"),tr("بسیار عالی","Excellent","ممتاز"),tr("عالی‌ترین تطابق","Ideal match","تطابق مثالي")];
  return labels[Math.max(0,Math.min(9,Math.floor(displayScore(score))-1))]!;
}
export function criterionName(key: Criterion): string {
  return ({days:tr("روزهای حضور","Campus days","أيام الحضور"),earlyDays:tr("ساعت شروع دلخواه","Preferred start time","وقت البدء المفضل"),idleHours:tr("فشردگی و ساعت خالی","Compactness and gaps","تقارب المحاضرات والفجوات"),otherTeachers:tr("استاد ترجیحی","Preferred instructors","الأساتذة المفضلون"),examCloseness:tr("فاصله امتحان‌ها","Exam spacing","تباعد الامتحانات"),imbalance:tr("توزیع متعادل کلاس‌ها","Balanced daily workload","توزيع المحاضرات"),outsidePreferredDays:tr("روزهای دلخواه","Preferred days","الأيام المفضلة"),units:tr("تعداد واحد","Credit load","الوحدات الدراسية")})[key];
}
