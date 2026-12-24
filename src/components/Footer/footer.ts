import { defineComponent } from 'html-primitives';
import { connect, machine } from './footer.machine';

export class Footer extends defineComponent('footer', { machine, connect }) {}
