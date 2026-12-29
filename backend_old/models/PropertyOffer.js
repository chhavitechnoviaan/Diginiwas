import mongoose from 'mongoose';
import {OFFER_STATUSES} from '../utils/insightRules.js';
const schema=new mongoose.Schema({
 propertyId:{type:mongoose.Schema.Types.ObjectId,ref:'NewProperty',required:true},
 buyerId:{type:mongoose.Schema.Types.ObjectId,ref:'Buyer',required:true},
 sellerId:{type:mongoose.Schema.Types.ObjectId,ref:'Seller',required:true},
 amount:{type:Number,required:true,min:0.01,max:1e12},
 currency:{type:String,enum:['INR'],default:'INR'},
 message:{type:String,default:'',maxlength:1000},
 propertyTitle:{type:String,default:''},
 status:{type:String,enum:OFFER_STATUSES,default:'Pending',required:true},
 decidedAt:{type:Date,default:null},
 decidedBy:{type:mongoose.Schema.Types.ObjectId,default:null}
},{timestamps:true,versionKey:false});
schema.index({buyerId:1,createdAt:-1});
schema.index({sellerId:1,createdAt:-1});
schema.index({propertyId:1,buyerId:1},{unique:true,partialFilterExpression:{status:'Pending'}});
export default mongoose.model('PropertyOffer',schema);
