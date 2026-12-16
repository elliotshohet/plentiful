import { randomUUID } from 'node:crypto';
import { init,pool } from '@/lib/db';
import { calculatePayment } from '@/lib/rewards';
export async function POST(request: Request) {
 let input;
 try { input=await request.json(); } catch { return Response.json({error:'Invalid request.'},{status:400}); }
 try { await init(); } catch { return Response.json({error:'Database unavailable. Please try again.'},{status:503}); }
 const c=await pool.connect();
 try {
 await c.query('BEGIN');
 await c.query("SELECT id FROM customers WHERE id='alex' FOR UPDATE");
 const {rows}=await c.query("SELECT * FROM bills WHERE id=$1 AND customer_id='alex' FOR UPDATE",[input.billId]);
 const bill=rows[0];
 if(!bill) throw new Error('Bill not found.');
 if(bill.status==='paid') { await c.query('COMMIT'); return Response.json({ok:true,alreadyPaid:true}); }
 const balance=await c.query("SELECT COALESCE(SUM(amount),0)::int AS balance FROM reward_ledger WHERE customer_id='alex'");
 const amounts=calculatePayment(bill.total,input.rewards,balance.rows[0].balance);
 if(input.simulateFailure && amounts.card>0) throw new Error('Your simulated card was declined. Your rewards have not been used. Try again with the demo card.');
 const id=randomUUID();
 await c.query('INSERT INTO payments (id,bill_id,card,rewards,earned) VALUES ($1,$2,$3,$4,$5)',[id,bill.id,amounts.card,amounts.rewards,amounts.earned]);
 if(amounts.rewards) await c.query("INSERT INTO reward_ledger (customer_id,payment_id,amount,kind) VALUES ('alex',$1,$2,'redeemed')",[id,-amounts.rewards]);
 if(amounts.earned) await c.query("INSERT INTO reward_ledger (customer_id,payment_id,amount,kind) VALUES ('alex',$1,$2,'earned')",[id,amounts.earned]);
 await c.query("UPDATE bills SET status='paid' WHERE id=$1",[bill.id]);
 await c.query('COMMIT');
 return Response.json({ok:true,paymentId:id,...amounts});
 } catch(e) { await c.query('ROLLBACK'); return Response.json({error:e instanceof Error?e.message:'Payment could not be completed.'},{status:400}); }
 finally {c.release();}
}
