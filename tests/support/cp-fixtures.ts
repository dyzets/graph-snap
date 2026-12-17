// Real sample inputs from AtCoder and VNOI; each .json names its source and gives the
// expected result, worked out from the problem statement and not from the parser.
interface Fixture {
  readonly source: string;
  readonly expected: {
    readonly header: string;
    readonly indexBase: number;
    readonly weighted: boolean;
    readonly nodes: number;
    readonly edges: number;
  };
}

const texts = import.meta.glob<string>("../fixtures/cp-inputs/*.txt", {
  eager: true,
  query: "?raw",
  import: "default",
});
const infos = import.meta.glob<Fixture>("../fixtures/cp-inputs/*.json", {
  eager: true,
  import: "default",
});

export const cpFixtures = Object.entries(texts).map(([path, text]) => {
  const info = infos[path.replace(/\.txt$/, ".json")];
  if (info === undefined) throw new Error(`${path} has no .json`);
  const name = path.slice(path.lastIndexOf("/") + 1, -".txt".length);
  return { name, text, expected: info.expected };
});
