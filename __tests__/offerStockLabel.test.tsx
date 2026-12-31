import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('../src/components/TermsBulletField', () => ({ TermsBulletList: () => null }));
import { validateOfferStep, buildValidationMessage } from '../src/screens/MainFlow/Bottombar/Home/offerFlow/offerFlowValidation';
import OfferReviewStep from '../src/screens/MainFlow/Bottombar/Home/offerFlow/OfferReviewStep';
const cats = ['percentage', 'flat_discount', 'flat_amount', 'bogo', 'free_item', 'custom'];
describe.each(cats)('%s', (c) => {
  it.each([[false, 'Stock', 'winner'], [true, 'Winners', 'Stock']])('calendar=%s', (cal, want, not) => {
    const ctx: any = { step: 3, rewardCategory: c, subOfferTypes: [], rewardSetup: {}, title: 'a', description: 'b', startDateValue: new Date(), endDateValue: new Date(), selectedTemplateUri: 'x', isCalendarOffer: cal };
    for (const v of ['', '0', 'abc']) {
      const e = validateOfferStep({ ...ctx, winnerLimit: v });
      expect(Object.keys(e)).toEqual(['winnerLimit']);
      const m = `${e.winnerLimit} ${buildValidationMessage(e, cal as boolean)}`;
      expect(m).toContain(want); expect(m.toLowerCase()).not.toContain(String(not).toLowerCase());
    }
    expect(validateOfferStep({ ...ctx, winnerLimit: '25' })).toEqual({});
    let r: any;
    act(() => { r = renderer.create(<OfferReviewStep {...({ winnerLimit: '25', termsText: '', isCalendarOffer: cal, selectedRewardType: { value: c, label: c }, resolveAssetUrl: () => '', merchantItemMode: 'product' } as any)} />); });
    const t = r.root.findAllByType(Text).map((n: any) => [n.props.children].flat().join('')).join('|');
    expect(t).toContain(cal ? 'Winners|25 users' : 'Stock|25'); expect(t).not.toContain(cal ? 'Stock' : 'Winners');
  });
});
