import { RoadmapWriter } from './RoadmapWriter.ts';

new RoadmapWriter(process.env.INPUT_PATH?.trim() || '.').run();
