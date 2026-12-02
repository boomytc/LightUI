import { prefersReducedMotion } from "@lightui/study-kit";

export function smoothScrollTo(element: HTMLElement, top: number) {
  element.scrollTo({
    top,
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  });
}
