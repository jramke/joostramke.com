import { defineComponent } from 'html-primitives';
import { connect, machine } from './project-link.machine';

export class ProjectLink extends defineComponent('projectLink', { machine, connect }) {}
