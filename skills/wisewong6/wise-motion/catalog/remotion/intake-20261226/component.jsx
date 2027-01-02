// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame, useDelayRender, useVideoConfig} from 'remotion';

// 预览和导出共用同一个按时间求值的绘制函数。资源就绪时以最新的帧号补画一次。
export function SceneSurface({mount, spec, speed = 1, assetBase}) {
  const host = useRef(null), painter = useRef(null), time = useRef(0);
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  time.current = frame * 1000 / fps * Math.min(2, Math.max(.5, Number(speed) || 1));

  useLayoutEffect(() => {
    const handle = delayRender('准备 ' + spec.id);
    let draw, released = false, active = true;
    function release() {
      if (released) return;
      released = true;
      continueRender(handle);
    }
    function fail(error) {
      if (active) cancelRender(error);
      release();
    }
    try {
      draw = mount(host.current, spec, assetBase);
      painter.current = draw;
      draw.ready.then(() => {
        if (active) draw(time.current);
        release();
      }).catch(fail);
    } catch (error) {
      fail(error);
    }
    return () => {
      active = false;
      draw?.destroy();
      if (painter.current === draw) painter.current = null;
      release();
    };
  }, [mount, spec, assetBase, delayRender, continueRender, cancelRender]);

  useLayoutEffect(() => { painter.current?.(time.current); }, [frame, fps, speed]);
  return <AbsoluteFill style={{overflow: 'hidden'}}><div ref={host} style={{position: 'absolute', inset: 0}} /></AbsoluteFill>;
}
