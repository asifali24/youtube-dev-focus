'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Topics = require('../src/shared/topics.js');
const Storage = require('../src/shared/storage.js');

test('normalizeSettings produces clean defaults on null or malformed input', () => {
  const normalized = Storage.normalizeSettings(null);
  assert.equal(normalized.enabled, true);
  assert.equal(normalized.hideShorts, true);
  assert.deepEqual(normalized.disabledBuiltinTopics, []);
  assert.deepEqual(normalized.customTopics, []);
  assert.deepEqual(normalized.trustedChannels, []);

  const sanitized = Storage.normalizeSettings({
    enabled: 'not-a-boolean',
    disabledBuiltinTopics: ['java', 'non-existent-id', 'java'],
    customTopics: ['Kafka', 'kafka', '  Redis  ', '']
  });
  assert.equal(sanitized.enabled, true);
  assert.deepEqual(sanitized.disabledBuiltinTopics, ['java']);
  assert.equal(sanitized.customTopics.length, 2);
  assert.equal(sanitized.customTopics[0].label, 'Kafka');
  assert.equal(sanitized.customTopics[1].label, 'Redis');
});

test('addCustomTopicsToSettings parses comma-separated topics and deduplicates case-insensitively', () => {
  const first = Storage.addCustomTopicsToSettings(
    Topics.DEFAULT_SETTINGS,
    'Kafka, Spring AI, gRPC, kafka'
  );
  assert.equal(first.added.length, 3);
  assert.deepEqual(
    first.added.map((t) => t.label),
    ['Kafka', 'Spring AI', 'gRPC']
  );
  assert.deepEqual(first.skipped, ['kafka']);

  const second = Storage.addCustomTopicsToSettings(first.settings, 'GRPC, Razorpay');
  assert.equal(second.added.length, 1);
  assert.equal(second.added[0].label, 'Razorpay');
  assert.deepEqual(second.skipped, ['GRPC']);
  assert.equal(second.settings.customTopics.length, 4);
});

test('removeCustomTopicFromSettings and toggleCustomTopicInSettings work cleanly', () => {
  const added = Storage.addCustomTopicsToSettings(Topics.DEFAULT_SETTINGS, 'Kafka, Redis');
  const kafkaId = added.settings.customTopics[0].id;

  const toggled = Storage.toggleCustomTopicInSettings(added.settings, kafkaId);
  assert.equal(toggled.customTopics[0].enabled, false);
  assert.equal(toggled.customTopics[1].enabled, true);

  const removed = Storage.removeCustomTopicFromSettings(toggled, kafkaId);
  assert.equal(removed.customTopics.length, 1);
  assert.equal(removed.customTopics[0].label, 'Redis');
});

test('setAllBuiltinTopics enables and disables all built-in packs', () => {
  const allOff = Storage.setAllBuiltinTopics(Topics.DEFAULT_SETTINGS, false);
  assert.equal(allOff.disabledBuiltinTopics.length, Topics.BUILTIN_TOPICS.length);

  const allOn = Storage.setAllBuiltinTopics(allOff, true);
  assert.equal(allOn.disabledBuiltinTopics.length, 0);
});

test('trusted channel add/dedupe/remove works properly', () => {
  const r1 = Storage.addTrustedChannelToSettings(Topics.DEFAULT_SETTINGS, 'ByteByteGo');
  assert.equal(r1.reason, 'ok');
  assert.equal(r1.settings.trustedChannels.length, 1);

  const r2 = Storage.addTrustedChannelToSettings(r1.settings, '@bytebytego');
  assert.equal(r2.reason, 'duplicate');
  assert.equal(r2.added, null);

  const removed = Storage.removeTrustedChannelFromSettings(r1.settings, r1.added.id);
  assert.equal(removed.trustedChannels.length, 0);
});
