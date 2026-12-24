import { defineComponent } from 'html-primitives';
import { connect, machine } from './elastic-div.machine';

export class ElasticDiv extends defineComponent('elasticDiv', { machine, connect }) {}
