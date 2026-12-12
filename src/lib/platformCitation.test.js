import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import {
  PLATFORM_PAPER, PLATFORM_VERSION, howToCiteLines, platformBibtex, platformCitations, platformInText, resultsCitationCff,
} from './platformCitation';

const ENV = { ...process.env };
afterEach(() => { process.env = { ...ENV }; });

test('version matches package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  expect(PLATFORM_VERSION).toBe(pkg.version);
});

test('the published paper (hard-coded DOI) is cited first, with the software', () => {
  delete process.env.REACT_APP_PLATFORM_PAPER_DOI;
  delete process.env.REACT_APP_PLATFORM_DOI;
  const c = platformCitations({ version: '1.2.3' });
  expect(c.paper).not.toBeNull();
  expect(c.apa).toBe('Yang, S., Liang, X., Gu, Y., Quintana, M., Ito, K., Li, J., Torkko, J., Fan, Z., & Biljecki, F. (2026). SP-Survey: An open-source platform and template library for visual assessment of urban environments. *Environment and Planning B: Urban Analytics and City Science*. https://doi.org/10.1177/23998083261516170');
  expect(c.bibtex).toMatch(/doi     = \{10\.1177\/23998083261516170\}/);
  expect(c.bibtex).toMatch(/title   = \{\{SP-Survey\}: An open-source platform/);
  expect(c.software.apa).toMatch(/^Urban Analytics Lab, National University of Singapore\. \(2026\)\. \*SP-Survey\* \(Version 1\.2\.3\)/);
  expect(`${c.all.apa}\n${c.all.bibtex}`).not.toMatch(/in press|under review|accepted/i);
  expect(platformInText()).toEqual({ author: 'Yang et al.', year: '2026' });
});

test('a build-time DOI still overrides the hard-coded one', () => {
  process.env.REACT_APP_PLATFORM_PAPER_DOI = 'https://doi.org/10.1177/2399808X26000001';
  process.env.REACT_APP_PLATFORM_DOI = '10.5281/zenodo.123';
  const c = platformCitations({ version: '1.2.3' });
  expect(c.apa).toMatch(/^Yang, S\., Liang, X\., Gu, Y\., Quintana, M\., Ito, K\., Li, J\., Torkko, J\., Fan, Z\., & Biljecki, F\. \(2026\)\. SP-Survey: An open-source platform/);
  expect(c.apa).toMatch(/https:\/\/doi\.org\/10\.1177\/2399808X26000001$/);
  expect(c.bibtex).toMatch(/^@article\{yang2026spsurvey,/);
  expect(c.bibtex).toMatch(/doi     = \{10\.1177\/2399808X26000001\}/);
  expect(c.text).toBe('Data were collected with SP-Survey (Sijie Yang et al., 2026; version 1.2.3, https://sp-survey.org).');
  expect(c.software.apa).toMatch(/https:\/\/doi\.org\/10\.5281\/zenodo\.123$/);
  expect(c.all.bibtex.match(/^@/gm)).toHaveLength(2);
  expect(platformInText().author).toBe('Yang et al.');
  expect(PLATFORM_PAPER.authors).toHaveLength(9);
});

test('results CITATION.cff is valid YAML and lists the paper, then the software', () => {
  delete process.env.REACT_APP_PLATFORM_PAPER_DOI;
  const doc = yaml.load(resultsCitationCff({ project: { name: 'Street "safety"' }, releaseDate: '2026-10-22' }));
  expect(doc['cff-version']).toBe('1.2.0');
  expect(doc.title).toBe('Street "safety"');
  expect(doc.references.map((r) => r.type)).toEqual(['article', 'software']);
  expect(doc.references[0].doi).toBe('10.1177/23998083261516170');
  expect(doc.references[0].authors).toHaveLength(9);
  expect(doc.references[1].version).toBe(PLATFORM_VERSION);
});

test('README lines and references.bib', () => {
  expect(howToCiteLines()[0]).toBe('How to cite SP-Survey:');
  expect(howToCiteLines().join('\n')).not.toMatch(/\*/);
  const bib = platformBibtex();
  expect(bib.match(/^@/gm)).toHaveLength(2);
});
