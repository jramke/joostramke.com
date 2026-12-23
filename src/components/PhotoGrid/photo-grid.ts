import { defineComponent } from 'html-primitives';
import { connect, machine } from './photo-grid.machine';

export class PhotoGrid extends defineComponent('photoGrid', { machine, connect }) {}
