import mongoose from 'mongoose';
// One counted view for one logged-in buyer/property per IST calendar day.
// Deterministic _id gives concurrency-safe deduplication even before secondary indexes finish building.
const schema=new mongoose.Schema({
  _id:{type:String,required:true},
  propertyId:{type:mongoose.Schema.Types.ObjectId,ref:'NewProperty',required:true},
  buyerId:{type:mongoose.Schema.Types.ObjectId,ref:'Buyer',required:true},
  day:{type:String,required:true},
  createdAt:{type:Date,required:true}
},{versionKey:false});
schema.index({buyerId:1,createdAt:-1});
schema.index({propertyId:1,createdAt:-1});
export default mongoose.model('PropertyViewEvent',schema);
