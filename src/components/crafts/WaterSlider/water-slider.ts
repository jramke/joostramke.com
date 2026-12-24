import { defineComponent } from 'html-primitives';
import { connect, machine } from './water-slider.machine';

export class WaterSlider extends defineComponent('waterSlider', { machine, connect }) {}
