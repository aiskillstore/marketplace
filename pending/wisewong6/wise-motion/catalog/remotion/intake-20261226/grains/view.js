// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as Matter from './sand.js';
import {camera, clamp} from './optics.js';
// 只取全屏材料画面，初态 5189，固定观察方位，不跟随选中粒子。
export function viewAt(record, time, aspectRatio) {
    const viewPeak = record.high;
    // 落底前固定机位，便于直接看出下落距离。之后再缓慢收拢到堆积范围。
    const impact=record.impact??28;
    const progress=clamp((time-impact)/(128-impact),0,1);
    const h=1-progress*progress*(3-2*progress);
    const yaw=.228,aspect=aspectRatio,ca=Math.abs(Math.cos(yaw)),sa=Math.abs(Math.sin(yaw));
    // 较扁的横向画布降低俯角，给平面展开留出水平宽度。
    const basePitch=clamp(.685-.66*(aspect-.935),.37,.72);
    const pitch=clamp(basePitch-h*(basePitch-.43),.105,1.51);
    const extentX=Matter.X*ca+Matter.Z*sa,extentZ=Matter.Z*ca+Matter.X*sa;
    const height=viewPeak+(Matter.Y-viewPeak)*h;
    const span=Math.max((extentX+15)/aspect,
      (extentZ*Math.sin(pitch)+height*Math.cos(pitch)+16));
    const pivot=[0,height*(.39+.11*h),0];
    return camera(pivot,yaw,pitch,350,span,aspect,true);
}
