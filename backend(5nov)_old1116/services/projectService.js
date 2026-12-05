import mongoose from 'mongoose';
import Project from '../models/Project.js';
import {getPropertyCollection} from './unifiedPropertyService.js';
import {livePropertyFilter} from './V1/discoveryService.js';
import {normalizePropertyImages,propertyImageUrl} from '../utils/propertyImages.js';
export const activeFilter={isActive:{$ne:false},deletedByAccount:{$ne:true}};
export const error=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
export const lookup=id=>({$or:[{projectId:id},...(mongoose.isValidObjectId(id)?[{_id:id}]:[])]});
export async function resolveProperties(ids){if(!Array.isArray(ids)||!ids.length||ids.some(x=>typeof x!=='string'||!x.trim()))throw error('propertyIds must be a non-empty string array');const unique=[...new Set(ids)];const rows=await getPropertyCollection().find({...activeFilter,$or:[{propertyId:{$in:unique}},{_id:{$in:unique.filter(x=>mongoose.isValidObjectId(x)).map(x=>new mongoose.Types.ObjectId(x))}}]}).toArray();if(unique.some(id=>!rows.some(r=>r.propertyId===id||String(r._id)===id)))throw error('One or more properties are unavailable',404);return rows.map(r=>r._id);}
export async function projectDetails(project,buyer=false){const rows=await getPropertyCollection().find({_id:{$in:project.properties},...(buyer?livePropertyFilter:activeFilter)}).toArray();const properties=rows.map(p=>({_id:p._id,propertyId:p.propertyId,title:p.title,sourceModel:p.sourceModel,location:p.location,city:p.city||p.location?.city,locality:p.locality||p.location?.locality,price:p.price,rent:p.rent,category:p.category,propertyType:p.propertyType,transactionType:p.transactionType,status:p.status,images:normalizePropertyImages(p)}));return {_id:project._id,projectId:project.projectId,title:project.title,location:project.location,ownerName:project.ownerName,status:project.status,propertyCount:properties.length,image:rows.map(propertyImageUrl).find(Boolean)||'',properties};}
export async function publicProjects(){const projects=await Project.find({status:'Active'}).sort({createdAt:-1}).lean();return (await Promise.all(projects.map(p=>projectDetails(p,true)))).filter(p=>p.propertyCount).map(({properties,...p})=>p);}
