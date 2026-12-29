import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const projectRoot = process.cwd();
const routingModulePath = path.join(projectRoot, 'src', 'lib', 'config', 'hostnameRouting.ts');
const appPath = path.join(projectRoot, 'src', 'App.tsx');
const careersRoutesPath = path.join(projectRoot, 'src', 'careers', 'routes.tsx');
const comingSoonPath = path.join(projectRoot, 'src', 'pages', 'ComingSoon.tsx');
const dpComingSoonPath = path.join(projectRoot, 'src', 'pages', 'DistrictPartnerComingSoon.tsx');
const headerPath = path.join(projectRoot, 'src', 'components', 'layout', 'Header.tsx');
const topInfoBarPath = path.join(projectRoot, 'src', 'components', 'layout', 'TopInfoBar.tsx');
const mainDomainHtmlPath = path.join(projectRoot, 'public-main-domain', 'index.html');

const routingSource = fs.readFileSync(routingModulePath, 'utf8');
const appSource = fs.readFileSync(appPath, 'utf8');
const careersRoutesSource = fs.readFileSync(careersRoutesPath, 'utf8');
const comingSoonSource = fs.readFileSync(comingSoonPath, 'utf8');
const dpComingSoonSource = fs.readFileSync(dpComingSoonPath, 'utf8');
const headerSource = fs.readFileSync(headerPath, 'utf8');
const topInfoBarSource = fs.readFileSync(topInfoBarPath, 'utf8');
const mainDomainHtml = fs.readFileSync(mainDomainHtmlPath, 'utf8');

test('Original Header restored: exact nav order, no Login/Explore Opportunities duplication, Login preserved in TopInfoBar', () => {
  const expectedOrder = ['Home', 'About', 'Programmes', 'Services', 'Media', 'Gallery', 'Careers', 'Transparency', 'Start-Up Fund', 'Contact'];
  const navMatch = headerSource.match(/const navLinks:\s*NavItem\[\]\s*=\s*\[([\s\S]*?)\n\];/);
  assert.ok(navMatch, 'navLinks must exist');
  const labels = [...navMatch[1].matchAll(/^\s*(?:\{\s*)?label:\s*'([^']+)'/gm)]
    .map((m) => m[1])
    .filter((l) => expectedOrder.includes(l));
  assert.deepEqual(labels, expectedOrder);

  assert.doesNotMatch(headerSource, /Explore Opportunities/);
  assert.doesNotMatch(headerSource, /careersNavLinks/);
  assert.doesNotMatch(headerSource, /overflow-x-auto/);
  assert.doesNotMatch(headerSource, /path:\s*'\/login'/);
  assert.match(headerSource, /Partner With Us/);
  assert.match(topInfoBarSource, /to="\/login"[\s\S]{0,420}Login/);
});

test('District Partner page has dedicated approved copy and disabled Registration Coming Soon button', () => {
  assert.match(dpComingSoonSource, /Building Stronger Partnerships\. Creating Greater Impact\./);
  assert.match(dpComingSoonSource, /Stay Connected\. Be Part of What&apos;s Next\./);
  assert.match(dpComingSoonSource, /disabled[\s\S]{0,420}Registration Coming Soon/);
  assert.doesNotMatch(dpComingSoonSource, /Apply Now|Register Now|EntrepreneurAssessmentWizard|edpPaymentService/);
});

test('Other locked sections use exact short approved Coming Soon message', () => {
  assert.match(comingSoonSource, /We&apos;re Working to Bring You More\./);
  assert.match(comingSoonSource, /This section is currently being updated/);
  assert.match(comingSoonSource, /Thank You for Your Patience and Support\./);
  assert.doesNotMatch(comingSoonSource, /A New Chapter Is Taking Shape|Building Stronger Partnerships/);
});

test('App.tsx route mapping enforces unified FoundationOpportunitiesHome on root/www and /home, Careers-live, DistrictPartnerComingSoon, and generic ComingSoon', () => {
  assert.match(appSource, /if\s*\(portalSurface\s*===\s*'under_construction'\)\s*\{[\s\S]*?withLayout\(<FoundationOpportunitiesHome\s*\/>\)[\s\S]*?\}/);
  assert.match(appSource, /path="\/"[\s\S]*?portalSurface\s*===\s*'careers'\s*\?\s*withLayout\(<CareersLanding\s*\/>\)\s*:\s*withLayout\(<Home\s*\/>\)/);
  assert.match(appSource, /path="\/home"[\s\S]*?portalSurface\s*===\s*'careers'\s*\?\s*withLayout\(<FoundationOpportunitiesHome\s*\/>\)\s*:\s*withLayout\(<Home\s*\/>\)/);
  assert.match(appSource, /path="\/district-partner"\s+element=\{withLayout\(<DistrictPartnerComingSoon\s*\/>\)\}/);
  assert.match(careersRoutesSource, /path="\/careers"\s+element=\{withLayout\(<CareersHome\s*\/>\)\}/);

  for (const lockedPath of ['/about', '/projects', '/services', '/media', '/gallery', '/downloads', '/transparency', '/contact', '/entrepreneur', '/maha-agri/entrepreneur', '/edp-wizard']) {
    const escaped = lockedPath.replace(/\//g, '\\/');
    assert.match(appSource, new RegExp(`path="${escaped}"[\\s\\S]{0,180}ComingSoon`), `Route ${lockedPath} must render ComingSoon`);
  }
});

test('Main Domain Coming Soon HTML has exact approved copy, both links, and zero JS/secrets', () => {
  assert.match(mainDomainHtml, /A New Chapter Is Taking Shape\./);
  assert.match(mainDomainHtml, /Abhinav Bharat Foundation/);
  assert.match(mainDomainHtml, /Explore Our Opportunities/);
  assert.match(mainDomainHtml, /href="https:\/\/careers\.abfindiagov\.org\/careers"/);
  assert.match(mainDomainHtml, /Explore Careers/);
  assert.match(mainDomainHtml, /href="https:\/\/careers\.abfindiagov\.org\/district-partner"/);
  assert.match(mainDomainHtml, /Explore District Partner/);
  assert.match(mainDomainHtml, /Together, Let&apos;s Create Meaningful Impact\./);
  assert.doesNotMatch(mainDomainHtml, /<script/i);
  assert.doesNotMatch(mainDomainHtml, /supabase|api\.abfindiagov\.org|service_role/i);
});

test('hostnameRouting.ts defines exact production hostnames', () => {
  assert.match(routingSource, /'careers\.abfindiagov\.org'/);
  assert.match(routingSource, /'abfindiagov\.org'/);
  assert.match(routingSource, /'www\.abfindiagov\.org'/);
  assert.match(routingSource, /'partners\.abfindiagov\.org'/);
});
