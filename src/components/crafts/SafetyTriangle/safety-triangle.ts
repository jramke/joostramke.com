import { defineComponent } from 'html-primitives';
import { connect, machine } from './safety-triangle.machine';

export class SafetyTriangle extends defineComponent('safetyTriangle', { machine, connect }) {}
