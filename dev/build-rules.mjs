// Erzeugt site/../database.rules.json aus lesbaren Bausteinen.
import { writeFileSync } from 'node:fs';

const M = "(auth != null && root.child('config/accessCode').exists() && root.child('members/' + auth.uid).val() === root.child('config/accessCode').val())";
const H = `(${M} && root.child('rooms/' + $r + '/meta/hostUid').val() === auth.uid)`;
const STALE = `(${M} && root.child('roomAges/' + $r).isNumber() && root.child('roomAges/' + $r).val() < now - 43200000 && !newData.exists())`;
const P = (p) => `root.child('rooms/' + $r + '/presence/' + data.val() + '${p}')`;

const rules = {
  rules: {
    config: { '.read': false, '.write': false },
    members: {
      $uid: {
        '.read': 'auth != null && auth.uid === $uid',
        '.write': 'auth != null && auth.uid === $uid',
        '.validate': "newData.isString() && newData.val() === root.child('config/accessCode').val()",
      },
    },
    roomAges: {
      '.read': `${M} && query.orderByValue == true && query.endAt != null && query.endAt < now - 43200000`,
      $r: {
        '.write': `${H} || ${STALE}`,
        '.validate': 'newData.isNumber()',
      },
    },
    rooms: {
      $r: {
        '.read': `${M} && $r.matches(/^[A-Z0-9]{5}$/)`,
        '.write': `${H} || ${STALE}`,
        meta: {
          '.write': `${M} && $r.matches(/^[A-Z0-9]{5}$/) && !data.exists() && newData.child('hostUid').val() === auth.uid`,
          hostUid: {
            '.write': `${M} && newData.val() === auth.uid && root.child('rooms/' + $r + '/who/' + auth.uid).isString() && root.child('rooms/' + $r + '/who/' + auth.uid).val().beginsWith('p') && (!${P('')}.exists() || (${P('/online')}.val() === false && ${P('/lastSeen')}.val() < now - 240000))`,
          },
        },
        seats: {
          $i: {
            '.write': `${M} && $i.matches(/^[0-5]$/) && ((!data.exists() && newData.child('uid').val() === auth.uid && root.child('rooms/' + $r + '/meta/status').val() !== 'play') || (data.child('uid').val() === auth.uid && !newData.exists()))`,
            '.validate': "newData.hasChildren(['uid', 'name']) && newData.child('name').isString() && newData.child('name').val().length >= 1 && newData.child('name').val().length <= 16",
          },
        },
        specs: {
          $i: {
            '.write': `${M} && $i.matches(/^[0-3]$/) && ((!data.exists() && newData.child('uid').val() === auth.uid) || (data.child('uid').val() === auth.uid && !newData.exists()))`,
            '.validate': "newData.hasChildren(['uid', 'name']) && newData.child('name').isString() && newData.child('name').val().length >= 1 && newData.child('name').val().length <= 16",
          },
        },
        who: {
          $uid: {
            '.write': `${M} && auth.uid === $uid`,
            '.validate': "newData.isString() && ((newData.val().matches(/^p[0-5]$/) && newData.parent().parent().child('seats/' + newData.val().replace('p', '') + '/uid').val() === $uid) || (newData.val().matches(/^s[0-3]$/) && newData.parent().parent().child('specs/' + newData.val().replace('s', '') + '/uid').val() === $uid))",
          },
        },
        presence: {
          $uid: {
            '.write': 'auth != null && auth.uid === $uid',
          },
        },
        actions: {
          $a: {
            '.write': `${M} && !data.exists() && newData.child('uid').val() === auth.uid && root.child('rooms/' + $r + '/who/' + auth.uid).exists()`,
          },
        },
      },
    },
    hands: {
      $r: {
        '.read': H,
        '.write': `${H} || ${STALE}`,
        $uid: { '.read': `${M} && auth.uid === $uid` },
      },
    },
    secret: {
      $r: {
        '.read': H,
        '.write': `${H} || ${STALE}`,
      },
    },
  },
};

const out = new URL('../firebase/database.rules.json', import.meta.url);
writeFileSync(out, JSON.stringify(rules, null, 2) + '\n');
console.log('geschrieben:', out.pathname);
