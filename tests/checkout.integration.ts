import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POST} from '../app/api/checkout/route';
import {init,pool} from '../lib/db';
const prefix=`test-${Date.now()}`;
const ids=[`${prefix}-success`,`${prefix}-decline`,`${prefix}-concurrent-a`,`${prefix}-concurrent-b`,`${prefix}-rewards`];
const pay=(billId:string,rewards:number,simulateFailure=false)=>POST(new Request('http://localhost/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({billId,rewards,simulateFailure})}));
test('persistent checkout, rollback, duplicate requests, and concurrent reward spending',async()=>{
 await init();
 const balance=async()=>Number((await pool.query("SELECT COALESCE(SUM(amount),0) AS amount FROM reward_ledger WHERE customer_id='alex'")).rows[0].amount);
 const initial=await balance();
 try {
 for(const id of ids)await pool.query("INSERT INTO bills (id,customer_id,merchant_id,total) VALUES ($1,'alex','sunday',10000)",[id]);
 const success=await pay(ids[0],0);assert.equal(success.status,200);assert.equal(await balance(),initial+3000);
 const repeat=await pay(ids[0],0);assert.equal(repeat.status,200);assert.equal((await repeat.json()).alreadyPaid,true);assert.equal(await balance(),initial+3000);
 const declined=await pay(ids[1],100,true);assert.equal(declined.status,400);assert.equal(await balance(),initial+3000);
 assert.equal((await pool.query('SELECT status FROM bills WHERE id=$1',[ids[1]])).rows[0].status,'pending');
 const current=await balance();
 await pool.query('UPDATE bills SET total=$1 WHERE id=ANY($2)',[current,ids.slice(2)]);
 const concurrent=await Promise.all([pay(ids[2],current),pay(ids[3],current)]);
 assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,400]);assert.equal(await balance(),0);
 const row=(await pool.query('SELECT * FROM payments WHERE bill_id=ANY($1)',[ids.slice(2,4)])).rows[0];assert.equal(row.card,0);assert.equal(row.earned,0);
 const duplicate=await Promise.all([pay(ids[4],0),pay(ids[4],0)]);assert.deepEqual(duplicate.map(r=>r.status),[200,200]);
 assert.equal(Number((await pool.query('SELECT COUNT(*) AS n FROM payments WHERE bill_id=$1',[ids[4]])).rows[0].n),1);
 }finally{
 await pool.query('DELETE FROM reward_ledger WHERE payment_id IN (SELECT id FROM payments WHERE bill_id=ANY($1))',[ids]);
 await pool.query('DELETE FROM payments WHERE bill_id=ANY($1)',[ids]);
 await pool.query('DELETE FROM bills WHERE id=ANY($1)',[ids]);
 assert.equal(await balance(),initial);
 await pool.end();
 }
});
