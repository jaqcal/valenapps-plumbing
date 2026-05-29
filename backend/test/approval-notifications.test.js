const assert = require('node:assert/strict');
const { describe, test } = require('node:test');

process.env.NODE_ENV = 'test';

const { _test } = require('../src/lib/approval-notifications');

describe('Super admin approval notifications', () => {
  test('parses comma-delimited notification recipients', () => {
    assert.deepEqual(
      _test.commaList('admin@example.com, owner@example.com, ,ops@example.com '),
      ['admin@example.com', 'owner@example.com', 'ops@example.com'],
    );
  });

  test('builds pending company notification copy', () => {
    const details = _test.notificationDetails({
      companyId: 'company-123',
      companyName: 'Cal Coast Service',
      email: 'owner@example.com',
      firstName: 'Ava',
      lastName: 'Mason',
    });

    assert.equal(details.subject, 'New company pending approval: Cal Coast Service');
    assert.match(details.emailText, /Company: Cal Coast Service/);
    assert.match(details.emailText, /Admin: Ava Mason/);
    assert.match(details.emailText, /Admin email: owner@example.com/);
    assert.match(details.emailText, /Company ID: company-123/);
    assert.match(details.smsText, /Valen Apps approval needed/);
    assert.match(details.smsText, /Cal Coast Service/);
  });
});
