import { EverydayTooltip } from './everyday';
import type { TooltipProps } from './shared';
import './soft.css';

export const TooltipSoft = (props: TooltipProps) => <EverydayTooltip {...props} look="tooltip-soft" />;
