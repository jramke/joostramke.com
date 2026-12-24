import { defineComponent } from 'html-primitives';
import { connect, machine } from './magnetic-button.machine';

export class MagneticButton extends defineComponent('magneticButton', { machine, connect }) {}
