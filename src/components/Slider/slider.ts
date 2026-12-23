import { defineComponent } from 'html-primitives';
import { connect, machine } from './slider.machine';

export class Slider extends defineComponent('slider', { machine, connect }) {}
