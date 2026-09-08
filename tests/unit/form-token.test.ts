import { describe,expect,it } from 'vitest';
import { createFormToken,verifyFormToken } from '../../server/utils/form-token';

describe('Signed registration form tokens',()=>{
  it('accepts a token only for the event that issued it',()=>{
    const token=createFormToken('event-one');
    expect(verifyFormToken(token,'event-one',0)).toBe(true);
    expect(verifyFormToken(token,'event-two',0)).toBe(false);
  });

  it('rejects tampered and incomplete tokens',()=>{
    const token=createFormToken('event-one');
    expect(verifyFormToken(token+'changed','event-one',0)).toBe(false);
    expect(verifyFormToken('invalid','event-one',0)).toBe(false);
  });
});
