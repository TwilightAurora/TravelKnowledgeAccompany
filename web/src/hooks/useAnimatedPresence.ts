import { useEffect, useState } from 'react';

/**
 * 双向渐进动画挂载控制器：
 * - open -> true：立即挂载 DOM，双层 rAF 后置 isVisible = true 触发 CSS 入场过渡；
 * - open -> false：立即置 isVisible = false 触发退场过渡，待 durationMs 后卸载 DOM。
 */
export function useAnimatedPresence(
  open: boolean,
  durationMs = 280
): { shouldRender: boolean; isVisible: boolean } {
  const [shouldRender, setShouldRender] = useState(open);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let timer = 0;

    if (open) {
      setShouldRender(true);
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
    } else {
      setIsVisible(false);
      timer = window.setTimeout(() => {
        setShouldRender(false);
      }, durationMs);
    }

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (timer) window.clearTimeout(timer);
    };
  }, [open, durationMs]);

  return { shouldRender, isVisible };
}
