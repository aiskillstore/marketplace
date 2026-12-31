import { EverydayTooltip } from './everyday';
import type { TooltipProps } from './shared';
import './sheet.css';

export const TooltipSheet = (props: TooltipProps) => <EverydayTooltip {...props} look="tooltip-sheet" />;
