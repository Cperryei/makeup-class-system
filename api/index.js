const express = require('express');
const cors = require('cors');
const path = require('path');
const supabase = require('../lib/supabase');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// ==================== AUTH ====================
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  const { data, error } = await supabase
    .from('users')
    .select('id, email, full_name, role, department')
    .eq('email', email)
    .eq('password', password)
    .single();

  if (error) {
    console.error('Supabase login error:', error);
    return res.status(401).json({
      error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
      debug: error.message
    });
  }
  if (!data) {
    return res.status(401).json({ error: 'ไม่พบข้อมูลผู้ใช้ในตาราง users' });
  }
  res.json(data);
});

app.post('/api/register', async (req, res) => {
  const { email, password, full_name, role, department } = req.body;

  if (!email || !password || !full_name) {
    return res.status(400).json({ error: 'กรุณากรอกข้อมูลให้ครบถ้วน' });
  }

  const { data, error } = await supabase
    .from('users')
    .insert([{
      email: email.trim(),
      password: password.trim(),
      full_name: full_name.trim(),
      role: role || 'teacher',
      department: department ? department.trim() : ''
    }])
    .select('id, email, full_name, role, department');

  if (error) {
    console.error('Supabase register error:', error);
    return res.status(400).json({
      error: 'ไม่สามารถสมัครสมาชิกได้ (อีเมลนี้อาจถูกใช้งานแล้ว)',
      debug: error.message
    });
  }
  res.json(data[0]);
});

// ==================== ข้อมูลพื้นฐาน ====================
app.get('/api/semesters', async (req, res) => {
  const { data, error } = await supabase.from('semesters').select('*').order('academic_year', { ascending: false });
  if (error) return res.status(400).json(error);
  res.json(data);
});

app.get('/api/teachers', async (req, res) => {
  const { data, error } = await supabase.from('users').select('id, full_name, department').eq('role', 'teacher');
  if (error) return res.status(400).json(error);
  res.json(data);
});

// ==================== รายวิชา (Courses) ====================
app.get('/api/courses', async (req, res) => {
  const { data, error } = await supabase.from('courses').select('*').order('course_code');
  if (error) return res.status(400).json(error);
  res.json(data);
});

app.post('/api/courses', async (req, res) => {
  const { course_code, course_name, credits } = req.body;
  const { data, error } = await supabase.from('courses').insert([{ course_code, course_name, credits }]).select();
  if (error) return res.status(400).json(error);
  res.json(data[0]);
});

app.delete('/api/courses/:id', async (req, res) => {
  const { error } = await supabase.from('courses').delete().eq('id', req.params.id);
  if (error) return res.status(400).json(error);
  res.json({ success: true });
});

// ==================== ห้องเรียน (Classrooms) ====================
app.get('/api/classrooms', async (req, res) => {
  const { data, error } = await supabase.from('classrooms').select('*').order('room_number');
  if (error) return res.status(400).json(error);
  res.json(data);
});

app.post('/api/classrooms', async (req, res) => {
  const { room_number, building, capacity } = req.body;
  const { data, error } = await supabase.from('classrooms').insert([{ room_number, building, capacity }]).select();
  if (error) return res.status(400).json(error);
  res.json(data[0]);
});

app.delete('/api/classrooms/:id', async (req, res) => {
  const { error } = await supabase.from('classrooms').delete().eq('id', req.params.id);
  if (error) return res.status(400).json(error);
  res.json({ success: true });
});

// ==================== ห้องนักศึกษา (Sections) ====================
app.get('/api/sections', async (req, res) => {
  const { data, error } = await supabase
    .from('sections')
    .select('*, courses(course_code, course_name), users(full_name), semesters(academic_year, term)')
    .order('id', { ascending: false });
  if (error) return res.status(400).json(error);
  res.json(data);
});

app.post('/api/sections', async (req, res) => {
  const { section_code, course_id, teacher_id, semester_id, student_count } = req.body;
  const { data, error } = await supabase
    .from('sections')
    .insert([{ section_code, course_id, teacher_id, semester_id, student_count }])
    .select();
  if (error) return res.status(400).json(error);
  res.json(data[0]);
});

app.delete('/api/sections/:id', async (req, res) => {
  const { error } = await supabase.from('sections').delete().eq('id', req.params.id);
  if (error) return res.status(400).json(error);
  res.json({ success: true });
});

// ==================== ตารางสอนอาจารย์ ====================
app.get('/api/teacher/schedule/:teacherId', async (req, res) => {
  const { data, error } = await supabase
    .from('schedules')
    .select('*, classrooms(room_number, building), sections!inner(section_code, teacher_id, courses(course_code, course_name))')
    .eq('sections.teacher_id', req.params.teacherId)
    .order('day_of_week')
    .order('start_time');
  if (error) return res.status(400).json(error);
  res.json(data);
});

app.get('/api/teacher/sections/:teacherId', async (req, res) => {
  const { data, error } = await supabase
    .from('sections')
    .select('*, courses(course_code, course_name), semesters(academic_year, term)')
    .eq('teacher_id', req.params.teacherId);
  if (error) return res.status(400).json(error);
  res.json(data);
});

// ==================== แบบฟอร์มขอสอนชดเชย & รายงาน ====================
app.get('/api/makeup-requests', async (req, res) => {
  const { semester_id, teacher_id } = req.query;
  let query = supabase
    .from('makeup_requests')
    .select(`
      *,
      users:teacher_id(full_name, department),
      sections:section_id(section_code, student_count, courses(course_code, course_name)),
      classrooms:classroom_id(room_number, building),
      semesters:semester_id(academic_year, term)
    `)
    .order('created_at', { ascending: false });

  if (semester_id) query = query.eq('semester_id', semester_id);
  if (teacher_id) query = query.eq('teacher_id', teacher_id);

  const { data, error } = await query;
  if (error) return res.status(400).json(error);
  res.json(data);
});

app.post('/api/makeup-requests', async (req, res) => {
  const { data, error } = await supabase.from('makeup_requests').insert([req.body]).select();
  if (error) return res.status(400).json(error);
  res.json(data[0]);
});

app.patch('/api/makeup-requests/:id/status', async (req, res) => {
  const { status } = req.body;
  const { data, error } = await supabase.from('makeup_requests').update({ status }).eq('id', req.params.id).select();
  if (error) return res.status(400).json(error);
  res.json(data[0]);
});

app.delete('/api/makeup-requests/:id', async (req, res) => {
  const { error } = await supabase.from('makeup_requests').delete().eq('id', req.params.id);
  if (error) return res.status(400).json(error);
  res.json({ success: true });
});

// สำหรับรันในเครื่อง (Local)
if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
}

module.exports = app;
