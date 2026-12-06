import { useLayoutEffect, useRef, type RefObject } from "react";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";

gsap.registerPlugin(Flip);

export function useSectionMotion(ref: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    if (!ref.current) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(ref.current, { opacity: .6, y: 8 }, { opacity: 1, y: 0, duration: .3, clearProps: "opacity,transform" });
    });
    return () => media.revert();
  }, [ref, key]);
}

export function useScheduleFlip(ref: RefObject<HTMLElement | null>, signature: string) {
  const previous = useRef<ReturnType<typeof Flip.getState> | null>(null);
  useLayoutEffect(() => {
    const elements = ref.current?.querySelectorAll(".block");
    if (!elements?.length) { previous.current = null; return; }
    const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = Flip.getState(elements);
    const tween = motion && previous.current
      ? Flip.from(previous.current, { targets: elements, duration: .32, ease: "power2.out", scale: true, prune: true })
      : null;
    previous.current = next;
    return () => { tween?.kill(); };
  }, [ref, signature]);
}
