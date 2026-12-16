import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculatePayment} from '../lib/rewards';
test('earns 30% only on card-funded portion',()=>assert.deepEqual(calculatePayment(10000,2000,4200),{card:8000,rewards:2000,earned:2400}));
test('fully reward-funded bill earns nothing',()=>assert.deepEqual(calculatePayment(2500,2500,4200),{card:0,rewards:2500,earned:0}));
test('rounds fractional rewards down to cents',()=>assert.equal(calculatePayment(1001,0,0).earned,300));
test('rejects invalid amounts and overspending',()=>{for(const rewards of [-1,4201,10001,1.1,NaN])assert.throws(()=>calculatePayment(10000,rewards,4200));});
