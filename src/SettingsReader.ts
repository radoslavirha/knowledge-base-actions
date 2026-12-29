import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { parse } from 'yaml';
import type { Settings } from './Settings.ts';

type Mapping = Record<string, unknown>;

/** Reads and checks the settings a knowledge base's repository holds. */
export class SettingsReader {
    private static readonly KB_YAML = 'kb.yaml';
    private static readonly OK_CONFIG = '.ok/config.yml';

    private readonly root: string;

    /** @param root Checkout of the knowledge base. */
    public constructor(root: string) {
        this.root = root;
    }

    /** Throws an error that names the setting which is missing or cannot be used. */
    public read(): Settings {
        const kbYaml = this.file(SettingsReader.KB_YAML);
        const roadmap = this.mapping(kbYaml, 'roadmap', '');
        const stage = this.mapping(roadmap, 'stage', 'roadmap.');

        return {
            contentRoot: this.contentFolder(this.file(SettingsReader.OK_CONFIG), kbYaml),
            output: this.inside(this.text(roadmap, 'output', 'roadmap.'), 'roadmap.output'),
            frontmatter: roadmap.frontmatter === undefined ? undefined : this.mapping(roadmap, 'frontmatter', 'roadmap.'),
            waitsFor: this.text(roadmap, 'waitsFor', 'roadmap.'),
            startWhen: this.text(roadmap, 'startWhen', 'roadmap.'),
            stage: {
                key: this.text(stage, 'key', 'roadmap.stage.'),
                running: this.texts(stage, 'running', 'roadmap.stage.'),
                finished: this.texts(stage, 'finished', 'roadmap.stage.'),
                closed: this.texts(stage, 'closed', 'roadmap.stage.')
            }
        };
    }

    private file(name: string): Mapping {
        const path = join(this.root, name);

        if (!existsSync(path)) {
            return {};
        }

        try {
            const data: unknown = parse(readFileSync(path, 'utf8'), { schema: 'core' });

            return this.isMapping(data) ? data : {};
        } catch (error) {
            throw new Error(`${name} does not parse: ${String(error)}`, { cause: error });
        }
    }

    private contentFolder(okConfig: Mapping, kbYaml: Mapping): string {
        const declared = (this.isMapping(okConfig.content) ? okConfig.content.dir : undefined) ?? kbYaml.contentRoot;

        if (typeof declared !== 'string' || declared.trim() === '') {
            throw new Error(`content.dir in ${SettingsReader.OK_CONFIG} or contentRoot in ${SettingsReader.KB_YAML} is required`);
        }

        return posix.join(this.inside(declared, 'The content folder'), './');
    }

    /** A path that stays inside the checkout, normalised. */
    private inside(path: string, name: string): string {
        const normal = posix.normalize(path);

        if (posix.isAbsolute(normal) || normal.split('/')[0] === '..') {
            throw new Error(`${name} must be a path inside the repository, not ${path}`);
        }

        return normal;
    }

    private mapping(parent: Mapping, key: string, prefix: string): Mapping {
        const value = this.required(parent, key, prefix);

        if (!this.isMapping(value)) {
            throw new Error(`${prefix}${key} in ${SettingsReader.KB_YAML} must be a mapping`);
        }

        return value;
    }

    private text(parent: Mapping, key: string, prefix: string): string {
        const value = this.required(parent, key, prefix);

        if (typeof value !== 'string' || value.trim() === '') {
            throw new Error(`${prefix}${key} in ${SettingsReader.KB_YAML} must be a text`);
        }

        return value;
    }

    private texts(parent: Mapping, key: string, prefix: string): string[] {
        const value = this.required(parent, key, prefix);

        if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) {
            throw new Error(`${prefix}${key} in ${SettingsReader.KB_YAML} must be a list of texts`);
        }

        return value;
    }

    private required(parent: Mapping, key: string, prefix: string): unknown {
        const value = parent[key];

        if (value === undefined || value === null) {
            throw new Error(`${prefix}${key} in ${SettingsReader.KB_YAML} is required`);
        }

        return value;
    }

    private isMapping(value: unknown): value is Mapping {
        return typeof value === 'object' && value !== null && !Array.isArray(value);
    }
}
