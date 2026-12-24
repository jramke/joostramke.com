import { defineComponent } from 'html-primitives';
import { connect, machine } from './navigation.machine';

export class Navigation extends defineComponent('navigation', { machine, connect }) {}
