import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
const schema = new mongoose.Schema({projectId:{type:String,unique:true,default:()=>`PRJ-${randomUUID()}`},title:{type:String,required:true,trim:true},location:{type:mongoose.Schema.Types.Mixed,required:true},ownerName:{type:String,required:true,trim:true},coverImage:{type:String,default:""},properties:[{type:mongoose.Schema.Types.ObjectId}],status:{type:String,enum:['Active','Inactive'],default:'Active'},createdBy:{type:mongoose.Schema.Types.ObjectId,required:true}},{timestamps:true});
schema.index({properties:1},{unique:true,partialFilterExpression:{'properties.0':{$exists:true}}});
export default mongoose.model('Project',schema);
