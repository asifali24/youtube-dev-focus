'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Topics = require('../src/shared/topics.js');
const Matcher = require('../src/shared/matcher.js');
const Storage = require('../src/shared/storage.js');

const defaultMatcher = Matcher.compileMatcher(Topics.DEFAULT_SETTINGS);

test('allows all explicitly requested core topics (Java, Spring Boot, DSA, Networking, HLD, LLD)', () => {
  const programmingVideos = [
    { title: 'Java 21 Virtual Threads Explained in 15 Minutes', channel: 'Java Brains' },
    { title: 'JVM Garbage Collection & Memory Internals Deep Dive', channel: 'Devoxx' },
    { title: 'Spring Boot Microservices Full Course 2026', channel: 'Amigoscode' },
    { title: 'Spring-Boot Security with JWT & OAuth2 Tutorial', channel: 'Daily Code Buffer' },
    { title: 'DSA Full Course in Java - Trees, Graphs, Dynamic Programming', channel: 'Kunal Kushwaha' },
    { title: 'LeetCode Hard: Sliding Window & Monotonic Stack', channel: 'NeetCode' },
    { title: 'Computer Networking Full Course: TCP/IP, DNS, HTTP/3 & QUIC', channel: 'Hussein Nasser' },
    { title: 'How Load Balancers and Reverse Proxies Work (NGINX)', channel: 'ByteByteGo' },
    { title: 'HLD: System Design of Uber and Payment Gateway with Kafka', channel: 'Gaurav Sen' },
    { title: 'High-Level Design: Consistent Hashing, Sharding & Redis Caching', channel: 'Jordan has no life' },
    { title: 'LLD: Machine Coding Parking Lot with SOLID Principles', channel: 'Concept && Coding' },
    { title: 'Low Level Design: Strategy & Observer Design Patterns', channel: 'Christopher Okhravi' }
  ];

  for (const video of programmingVideos) {
    const result = Matcher.evaluateVideo(video, defaultMatcher);
    assert.equal(
      result.allow,
      true,
      `Expected programming video to be allowed: "${video.title}" (got ${JSON.stringify(result)})`
    );
  }
});

test('allows additional CS & software engineering topics beyond the initial list', () => {
  const moreTechVideos = [
    { title: 'PostgreSQL B-Tree Indexing & Query Optimization', channel: 'CMU Database Group' },
    { title: 'Operating Systems: Deadlock, Mutex, Semaphores & Virtual Memory', channel: 'Neso Academy' },
    { title: 'Learn C++20 Smart Pointers and Move Semantics', channel: 'The Cherno' },
    { title: 'ASP.NET Core & C#12 Clean Architecture', channel: 'Nick Chapsas' },
    { title: 'Golang Concurrency Patterns & Goroutines', channel: 'Anthony GG' },
    { title: 'Rust Programming Tutorial - Ownership & Borrow Checker', channel: 'Let Get Rusty' },
    { title: 'Docker Compose & Kubernetes K8s Crash Course for DevOps', channel: 'TechWorld with Nana' },
    { title: 'TypeScript & React 19 Hooks Full Tutorial', channel: 'Web Dev Simplified' },
    { title: 'Building an Agentic RAG Pipeline with PyTorch and LangChain', channel: 'DeepLearningAI' },
    { title: 'Git Rebase vs Merge Explained Simply', channel: 'Fireship' },
    { title: 'OWASP Top 10: SQL Injection, XSS & CSRF Explained', channel: 'LiveOverflow' },
    { title: 'Flutter & Jetpack Compose Mobile App Development', channel: 'Philipp Lackner' }
  ];

  for (const video of moreTechVideos) {
    const result = Matcher.evaluateVideo(video, defaultMatcher);
    assert.equal(
      result.allow,
      true,
      `Expected tech video to be allowed: "${video.title}" (got ${JSON.stringify(result)})`
    );
  }
});

test('hides distracting non-programming videos and tricky English false positives', () => {
  const distractingVideos = [
    { title: 'I Survived 100 Hours in an Abandoned City!', channel: 'MrBeast' },
    { title: 'Top 20 Bollywood Party Songs 2026 Jukebox', channel: 'T-Series' },
    { title: 'IPL Final Last Over Thriller Highlights', channel: 'Star Sports' },
    { title: 'My Parents React to My Brand New Sports Car!', channel: 'Daily Vlogs' },
    { title: 'Oops! I Dropped My New Phone in the Pool!', channel: 'PrankBros' },
    { title: 'Massive Birthday Bash Vlog + Party Tour', channel: 'Lifestyle Hub' },
    { title: 'Hydro Flask vs Stanley Cup Ultimate Review', channel: 'Gear Reviews' },
    { title: 'Kitchen Storage Containers Organization Haul', channel: 'Home Decor' },
    { title: 'Spring Outfits Lookbook 2026 Fashion Haul', channel: 'Style Diary' },
    { title: 'Taylor Swift Eras Tour Full Concert Recap', channel: 'Pop Culture' },
    { title: 'Minecraft Java Edition 100 Days Hardcore Survival', channel: 'Gaming Pro' },
    { title: 'Rust Raid: Defending Our Clan Base Against 10 Players', channel: 'Rust Gamer' },
    { title: 'Best Javanese Street Food Tour in Indonesia', channel: 'Food Ranger' },
    { title: 'Going to College Morning Routine Vlog', channel: 'Campus Life' },
    { title: 'How Bears Hibernate in Winter Documentary', channel: 'Wild Earth' },
    { title: 'Walking With Swagger - Official Hip Hop Music Video', channel: 'Beats Studio' }
  ];

  for (const video of distractingVideos) {
    const result = Matcher.evaluateVideo(video, defaultMatcher);
    assert.equal(
      result.allow,
      false,
      `Expected distracting video to be HIDDEN: "${video.title}" (got ${JSON.stringify(result)})`
    );
  }
});

test('supports user custom topics including special symbols and overriding noise exclusions', () => {
  let settings = Storage.normalizeSettings(Topics.DEFAULT_SETTINGS);
  settings = Storage.addCustomTopicsToSettings(settings, 'Razorpay, Web3, C++, Minecraft').settings;
  const matcher = Matcher.compileMatcher(settings);

  const razorpayRes = Matcher.evaluateVideo(
    { title: 'Razorpay Checkout & Webhook Integration Walkthrough', channel: 'Startup Dev' },
    matcher
  );
  assert.equal(razorpayRes.allow, true);
  assert.equal(razorpayRes.reason, 'custom_topic');
  assert.equal(razorpayRes.matchedBy, 'Razorpay');

  // Custom topic explicitly overrides noise exclusion
  const minecraftRes = Matcher.evaluateVideo(
    { title: 'Minecraft Modding Tutorial', channel: 'Mod Maker' },
    matcher
  );
  assert.equal(minecraftRes.allow, true);
  assert.equal(minecraftRes.reason, 'custom_topic');

  // Unrelated videos still stay hidden
  const unrelatedRes = Matcher.evaluateVideo(
    { title: 'Best Pasta Recipe in 10 Minutes', channel: 'Chef Studio' },
    matcher
  );
  assert.equal(unrelatedRes.allow, false);
});

test('respects disabling built-in topics and custom topics individually', () => {
  let settings = Storage.toggleBuiltinTopicInSettings(Topics.DEFAULT_SETTINGS, 'java');
  settings = Storage.addCustomTopicsToSettings(settings, 'Solidity').settings;
  const solidityId = settings.customTopics[0].id;

  const matcherWithSolidity = Matcher.compileMatcher(settings);
  assert.equal(
    Matcher.evaluateVideo({ title: 'Core Java Collections Overview', channel: 'Academy' }, matcherWithSolidity).allow,
    false
  );
  assert.equal(
    Matcher.evaluateVideo({ title: 'Solidity Smart Contracts Basics', channel: 'Chain Dev' }, matcherWithSolidity).allow,
    true
  );

  // Disable the custom topic
  const disabledCustomSettings = Storage.toggleCustomTopicInSettings(settings, solidityId);
  const matcherWithoutSolidity = Matcher.compileMatcher(disabledCustomSettings);
  assert.equal(
    Matcher.evaluateVideo({ title: 'Solidity Smart Contracts Basics', channel: 'Chain Dev' }, matcherWithoutSolidity).allow,
    false
  );
});

test('supports trusted channels whitelist regardless of title keywords', () => {
  const res = Storage.addTrustedChannelToSettings(Topics.DEFAULT_SETTINGS, '@Fireship');
  const matcher = Matcher.compileMatcher(res.settings);

  const decision = Matcher.evaluateVideo(
    { title: 'The future just changed forever...', channel: 'Fireship' },
    matcher
  );
  assert.equal(decision.allow, true);
  assert.equal(decision.reason, 'trusted_channel');
});

test('handles YouTube Shorts toggle correctly', () => {
  const shortCodingVideo = {
    title: 'Java 21 Tip in 30 Seconds',
    channel: 'Java Tips',
    isShort: true
  };

  // Default hideShorts = true hides even coding Shorts
  assert.equal(Matcher.evaluateVideo(shortCodingVideo, defaultMatcher).allow, false);

  // With hideShorts = false, coding Shorts pass while distracting Shorts stay hidden
  const allowCodingShortsMatcher = Matcher.compileMatcher(
    Object.assign({}, Topics.DEFAULT_SETTINGS, { hideShorts: false })
  );
  assert.equal(Matcher.evaluateVideo(shortCodingVideo, allowCodingShortsMatcher).allow, true);
  assert.equal(
    Matcher.evaluateVideo({ title: 'Funny Cat Jump Fail', channel: 'Pets', isShort: true }, allowCodingShortsMatcher).allow,
    false
  );
});

test('allows all videos when extension is paused and ignores unloaded skeleton cards', () => {
  const pausedMatcher = Matcher.compileMatcher(
    Object.assign({}, Topics.DEFAULT_SETTINGS, { enabled: false })
  );
  const pausedDecision = Matcher.evaluateVideo(
    { title: 'Top 10 Funny Pranks', channel: 'FunTV' },
    pausedMatcher
  );
  assert.equal(pausedDecision.allow, true);
  assert.equal(pausedDecision.reason, 'extension_disabled');

  const skeletonDecision = Matcher.evaluateVideo(
    { title: '', channel: '', description: '' },
    defaultMatcher
  );
  assert.equal(skeletonDecision.allow, true);
  assert.equal(skeletonDecision.reason, 'pending_metadata');
});
