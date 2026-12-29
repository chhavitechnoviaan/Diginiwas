const DAY = 86400000;
const IST = 330 * 60000;
export const mongoId = value => /^[a-f0-9]{24}$/i.test(String(value ?? ''));
export const sameId = (a,b) => mongoId(a) && mongoId(b) && String(a).toLowerCase() === String(b).toLowerCase();
export const actorRole = actor => String(actor?.role || '').toLowerCase();
export const ownsBuyerId = (actor, id, allowAdmin = true) => (allowAdmin && actorRole(actor) === 'admin') || (actorRole(actor) === 'buyer' && sameId(actor.id,id));
export const istDay = date => new Date(new Date(date).getTime()+IST).toISOString().slice(0,10);
const dateStart = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Use YYYY-MM-DD for from and to');
  const time = Date.parse(value+'T00:00:00.000Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,10)!==value) throw new Error('Invalid calendar date');
  return time-IST;
};
export function insightRange(query={}, now=new Date(), defaultPeriod='30d') {
  const {from,to} = query;
  let period=query.period ?? defaultPeriod, start=null,end=null;
  if (from!==undefined || to!==undefined) {
    if (!from || !to) throw new Error('Both from and to are required');
    if (query.period!==undefined && query.period!=='custom') throw new Error('Use period or from/to, not both');
    start=dateStart(from); end=dateStart(to)+DAY;
    if (start>=end) throw new Error('from must not be after to');
    period='custom';
  } else if (period==='all') { /* all-time */ }
  else if (['7d','30d','90d'].includes(period)) {
    end=dateStart(istDay(now))+DAY;
    start=end-Number(period.slice(0,-1))*DAY;
  } else throw new Error('period must be 7d, 30d, 90d, all, or custom with from/to');
  return {
    period, timezone:'Asia/Kolkata',
    from: start===null?null:istDay(start),
    to: end===null?null:istDay(end-1),
    filter: start===null?{}:{createdAt:{$gte:new Date(start),$lt:new Date(end)}}
  };
}
export const rangeMetadata = ({period,timezone,from,to}) => ({period,timezone,from,to});
export const publicListing = property => property?.status==='Live' && property?.propertyVerificationStatus==='Verified' && property?.isActive!==false && property?.deletedByAccount!==true;
export const visitCountFilters = base => ({
  scheduled:{...base, status:{$in:['Upcoming','Rescheduled']}, approvalStatus:'Approved'},
  completed:{...base,status:'Completed'},
  all:base,
});
export const OFFER_STATUSES=['Pending','Accepted','Rejected','Withdrawn'];
export function offerTransition(role, action) {
  return (role==='seller' && ['Accepted','Rejected'].includes(action)) || (role==='buyer' && action==='Withdrawn');
}
export function offerAmount(value) {
  if (typeof value!=='number' || !Number.isFinite(value) || value<=0 || value>1e12 || Math.abs(value*100-Math.round(value*100))>1e-5) throw new Error('amount must be a positive INR number with up to 2 decimal places');
  return Math.round(value*100)/100;
}
