import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  requestId:{type:String,required:true,unique:true}, adminId:{type:mongoose.Schema.Types.ObjectId,required:true},
  title:{type:String,required:true}, message:{type:String,required:true},
  audience:{type:String,required:true,enum:['ALL_PARTNERS','ALL_SELLERS','INDIVIDUAL_PARTNER','INDIVIDUAL_SELLER','ALL_PARTNERS_SELLERS']},
  targetUserId:{type:mongoose.Schema.Types.ObjectId,default:null}, targetName:{type:String,default:''},
  targetCode:{type:String,default:''}, actionUrl:{type:String,default:''},
  status:{type:String,enum:['Sending','Sent','Failed'],default:'Sending',index:true},
  recipientCount:{type:Number,default:0}, successCount:{type:Number,default:0}, failureCount:{type:Number,default:0},
  noDeviceCount:{type:Number,default:0}, deviceCount:{type:Number,default:0},
  deviceSuccessCount:{type:Number,default:0}, deviceFailureCount:{type:Number,default:0},
  sentAt:{type:Date,default:Date.now}, finishedAt:{type:Date,default:null}, error:{type:String,default:''},
  countsFinal:{type:Boolean,default:false}
},{timestamps:true});
schema.index({sentAt:-1,_id:-1});
export default mongoose.models.MarketingPushCampaign || mongoose.model('MarketingPushCampaign',schema);
