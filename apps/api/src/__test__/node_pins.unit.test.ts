import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../../../..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const nvmrc = () => read('.nvmrc').trim();

const packageFiles = (): string[] =>
  ['apps', 'modules', 'packages'].flatMap((dir) =>
    fs
      .readdirSync(path.join(ROOT, dir), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `${dir}/${entry.name}/package.json`)
      .filter((file) => fs.existsSync(path.join(ROOT, file))),
  );

const matches = (file: string, pattern: RegExp): string[] =>
  [...read(file).matchAll(pattern)].map((match) => match[1] ?? '');

const enginesNode = (packageJson: string): unknown => {
  const parsed: unknown = JSON.parse(packageJson);
  if (typeof parsed !== 'object' || parsed === null || !('engines' in parsed)) return undefined;
  const { engines } = parsed;
  if (typeof engines !== 'object' || engines === null || !('node' in engines)) return undefined;
  return engines.node;
};

describe('Node pins', () => {
  it('every package that states engines.node states the version in .nvmrc', () => {
    expect(read('.node-version').trim()).toBe(nvmrc());
    const stated = packageFiles()
      .map((file) => ({ file, node: enginesNode(read(file)) }))
      .filter(({ node }) => node !== undefined);
    expect(stated.length).toBeGreaterThan(0);
    for (const { file, node } of stated) {
      expect({ file, node }).toEqual({ file, node: nvmrc() });
    }
  });

  it('every image and CI job runs the version in .nvmrc', () => {
    const version = nvmrc();
    const images = ['deploy/Dockerfile', 'deploy/Dockerfile.web', 'dev/Dockerfile.test'].flatMap(
      (file) => matches(file, /^FROM (node:\S+)/gm).map((image) => ({ file, image })),
    );
    const composed = matches('deploy/docker-compose.yml', /image: (node:\S+)/g).map((image) => ({
      file: 'deploy/docker-compose.yml',
      image,
    }));
    expect(images.length + composed.length).toBeGreaterThan(0);
    for (const { file, image } of [...images, ...composed]) {
      expect({ file, image }).toEqual({ file, image: `node:${version}-slim` });
    }

    const workflows = fs.readdirSync(path.join(ROOT, '.github/workflows')).filter((f) => f.endsWith('.yml'));
    const jobs = workflows.flatMap((workflow) =>
      matches(`.github/workflows/${workflow}`, /node-version: *(\S+)/g).map((node) => ({
        workflow,
        node,
      })),
    );
    expect(jobs.length).toBeGreaterThan(0);
    for (const { workflow, node } of jobs) {
      expect({ workflow, node }).toEqual({ workflow, node: version });
    }
  });

  it('the docs name the image version in .nvmrc', () => {
    const version = nvmrc();
    const named = ['CONTRIBUTING.md', 'deploy/SELF_HOSTING.md'].flatMap((file) =>
      matches(file, /node:(\d+\.\d+\.\d+)-slim/g).map((image) => ({ file, image })),
    );
    expect(named.length).toBeGreaterThan(0);
    for (const { file, image } of named) {
      expect({ file, image }).toEqual({ file, image: version });
    }
    expect(read('CONTRIBUTING.md')).toContain(`Node ${version}`);
  });

  it('the repository runs on Node 24.20 or later', () => {
    const [major, minor] = nvmrc().split('.').map(Number);
    expect(major).toBe(24);
    expect(minor).toBeGreaterThanOrEqual(20);
  });
});
