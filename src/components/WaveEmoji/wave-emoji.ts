import { defineComponent } from 'html-primitives';
import { connect, machine } from './wave-emoji.machine';

export class WaveEmoji extends defineComponent('waveEmoji', { machine, connect }) {}
