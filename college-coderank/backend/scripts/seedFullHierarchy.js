import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectDatabase } from "../src/config/db.js";
import { prisma } from "../src/db/prisma.js";

async function upsertAdmin({
  name,
  email,
  password,
  role,
  employeeId,
  phone,
  designation,
  qualification,
  directorateId = null,
  departmentId = null,
  assignedSections = [],
  assignedSubjects = [],
  reportsTo = null,
  createdBy = null
}) {
  const cleanEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);

  const existing = await prisma.admin.findUnique({ where: { email: cleanEmail } });
  if (existing) {
    return await prisma.admin.update({
      where: { id: existing.id },
      data: {
        name,
        password: passwordHash,
        role,
        employeeId: employeeId || existing.employeeId,
        phone: phone || existing.phone,
        designation,
        qualification,
        status: "active",
        mustChangePassword: false,
        directorateId,
        departmentId,
        assignedSections,
        assignedSubjects,
        reportsTo,
        createdBy: createdBy || existing.createdBy
      }
    });
  }

  // Ensure unique employeeId if already claimed
  let resolvedEmpId = employeeId;
  if (resolvedEmpId) {
    const empTaken = await prisma.admin.findUnique({ where: { employeeId: resolvedEmpId } });
    if (empTaken) resolvedEmpId = `${resolvedEmpId}-${Date.now().toString().slice(-4)}`;
  }

  return await prisma.admin.create({
    data: {
      name,
      email: cleanEmail,
      password: passwordHash,
      role,
      employeeId: resolvedEmpId,
      phone,
      designation,
      qualification,
      status: "active",
      mustChangePassword: false,
      directorateId,
      departmentId,
      assignedSections,
      assignedSubjects,
      reportsTo,
      createdBy
    }
  });
}

async function upsertDirectorate({ name, code, description, building, tpoId = null, createdBy = null }) {
  const existing = await prisma.directorate.findUnique({ where: { code } });
  if (existing) {
    return await prisma.directorate.update({
      where: { id: existing.id },
      data: {
        name,
        description,
        building,
        tpoId: existing.tpoId || tpoId,
        status: "active"
      }
    });
  }
  return await prisma.directorate.create({
    data: {
      name,
      code,
      description,
      building,
      tpoId,
      createdBy,
      status: "active"
    }
  });
}

async function upsertDepartment({ name, code, directorateId, buildingBlock, floor, contactEmail, createdBy = null }) {
  let existing = await prisma.department.findUnique({ where: { code } });
  if (!existing) {
    existing = await prisma.department.findFirst({
      where: {
        name: { equals: name, mode: "insensitive" }
      }
    });
  }

  if (existing) {
    return await prisma.department.update({
      where: { id: existing.id },
      data: {
        name,
        directorateId,
        buildingBlock,
        floor,
        contactEmail,
        status: "active"
      }
    });
  }

  return await prisma.department.create({
    data: {
      name,
      code,
      directorateId,
      buildingBlock,
      floor,
      contactEmail,
      sections: [],
      status: "active",
      createdBy
    }
  });
}

async function upsertClassroom({ roomNumber, name, building, floor, type, capacity, departmentId, directorateId }) {
  const existing = await prisma.classroom.findUnique({ where: { roomNumber } });
  if (existing) {
    return await prisma.classroom.update({
      where: { id: existing.id },
      data: { name, building, floor, type, capacity, departmentId, directorateId, isAvailable: true }
    });
  }
  return await prisma.classroom.create({
    data: {
      roomNumber,
      name,
      building,
      floor,
      type,
      capacity,
      departmentId,
      directorateId,
      hasProjector: true,
      hasSmartBoard: true,
      hasAirConditioning: true,
      isAvailable: true
    }
  });
}

async function upsertSection({ name, departmentId, directorateId, year, semester, primaryClassroomId = null, createdBy = null }) {
  const existing = await prisma.section.findFirst({
    where: {
      name,
      departmentId
    }
  });

  if (existing) {
    return await prisma.section.update({
      where: { id: existing.id },
      data: {
        directorateId,
        year,
        semester,
        primaryClassroomId: existing.primaryClassroomId || primaryClassroomId,
        status: "active"
      }
    });
  }

  const created = await prisma.section.create({
    data: {
      name,
      departmentId,
      directorateId,
      year,
      semester,
      academicYear: "2026-2027",
      capacity: 60,
      totalStudents: 0,
      primaryClassroomId,
      status: "active",
      createdBy
    }
  });

  // Ensure section name is listed on Department.sections array
  const dept = await prisma.department.findUnique({ where: { id: departmentId } });
  if (dept && !dept.sections.includes(name)) {
    await prisma.department.update({
      where: { id: dept.id },
      data: { sections: [...dept.sections, name] }
    });
  }

  return created;
}

async function upsertSubject({ name, code, credits, semester, type, departmentId, createdBy = null }) {
  const existing = await prisma.subject.findUnique({ where: { code } });
  if (existing) {
    return await prisma.subject.update({
      where: { id: existing.id },
      data: { name, credits, semester, type, departmentId }
    });
  }
  return await prisma.subject.create({
    data: {
      name,
      code,
      credits,
      semester,
      type,
      departmentId,
      createdBy
    }
  });
}

async function upsertStudent({
  name,
  email,
  studentId,
  password,
  branch,
  section,
  sectionId,
  year,
  leetcodeUsername,
  githubUsername,
  score = 120
}) {
  const cleanEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);

  const existing = await prisma.student.findUnique({ where: { email: cleanEmail } });
  if (existing) {
    return await prisma.student.update({
      where: { id: existing.id },
      data: {
        name,
        password: passwordHash,
        branch,
        section,
        sectionId,
        year,
        isActive: true,
        mustChangePassword: false
      }
    });
  }

  return await prisma.student.create({
    data: {
      name,
      email: cleanEmail,
      studentId,
      password: passwordHash,
      branch,
      section,
      sectionId,
      year,
      leetcodeUsername,
      githubUsername,
      stats: { totalSolved: Math.round(score / 4) },
      score,
      isActive: true,
      mustChangePassword: false
    }
  });
}

async function linkSectionTeacher(sectionId, teacherId) {
  const existing = await prisma.sectionTeacher.findUnique({
    where: {
      sectionId_teacherId: { sectionId, teacherId }
    }
  });
  if (!existing) {
    await prisma.sectionTeacher.create({
      data: { sectionId, teacherId }
    });
  }
}

async function upsertTimetableSlot({
  teacherId,
  sectionId,
  departmentId,
  subjectId,
  subjectName,
  classroomId,
  dayOfWeek,
  timeSlot,
  slotType = "Lecture",
  semester = 3
}) {
  const existing = await prisma.timetableAssignment.findFirst({
    where: { teacherId, sectionId, dayOfWeek, timeSlot }
  });
  if (existing) return existing;

  return await prisma.timetableAssignment.create({
    data: {
      teacherId,
      sectionId,
      departmentId,
      subjectId,
      subjectName,
      classroomId,
      dayOfWeek,
      timeSlot,
      slotType,
      academicYear: "2026-2027",
      semester
    }
  });
}

async function main() {
  await connectDatabase();
  console.log("=== Seeding Complete College Hierarchy ===");

  // 1. Test Super Admin (preserves existing real super admin piyushbarnwal811@gmail.com)
  const testSuperAdmin = await upsertAdmin({
    name: "Rungta Super Admin",
    email: "superadmin@rungta.org",
    password: "SuperAdmin@123",
    role: "super_admin",
    employeeId: "SA-TEST-01",
    phone: "+91 98000 10001",
    designation: "Chief University Administrator",
    qualification: "Ph.D. Management & CS"
  });
  console.log("Super Admin ready:", testSuperAdmin.email);

  // 2. Test TPO (preserves existing real TPO dinesh@rungta.ac.in)
  const testTpo = await upsertAdmin({
    name: "Dr. Vikram Malhotra (TPO)",
    email: "tpo@rungta.org",
    password: "Tpo@1234",
    role: "tpo",
    employeeId: "TPO-TEST-01",
    phone: "+91 98000 10002",
    designation: "Head - Training & Placement Office (TPO)",
    qualification: "Ph.D., MBA Placement Analytics",
    reportsTo: testSuperAdmin.id,
    createdBy: testSuperAdmin.id
  });
  console.log("TPO ready:", testTpo.email);

  // 3. Schools / Directorates
  const socse = await upsertDirectorate({
    name: "School of Computer Science & Engineering",
    code: "SOCSE",
    description: "Premier school for Computer Science, AI, Machine Learning & Software Systems.",
    building: "SOCSE Academic Block",
    tpoId: testTpo.id,
    createdBy: testSuperAdmin.id
  });

  const soit = await upsertDirectorate({
    name: "School of Information Technology",
    code: "SOIT",
    description: "School for Information Technology, Cloud Computing & Networking.",
    building: "SOIT IT Tower",
    tpoId: testTpo.id,
    createdBy: testSuperAdmin.id
  });

  const fet = await upsertDirectorate({
    name: "Faculty of Engineering & Technology",
    code: "FET",
    description: "Core Engineering & Interdisciplinary Technologies Faculty.",
    building: "FET Main Block",
    tpoId: testTpo.id,
    createdBy: testSuperAdmin.id
  });

  // 4. Directors (SOCSE + SOIT created with test passwords; FET keeps existing Dr. Prateek Agrawal)
  const dirSocse = await upsertAdmin({
    name: "Dr. Anurag Verma",
    email: "director.socse@rungta.org",
    password: "Director@123",
    role: "director",
    employeeId: "DIR-SOCSE-01",
    phone: "+91 98000 20001",
    designation: "Director - School of Computer Science & Engineering (SOCSE)",
    qualification: "Ph.D. Computer Science (IIT)",
    directorateId: socse.id,
    reportsTo: testTpo.id,
    createdBy: testTpo.id
  });
  await prisma.directorate.update({
    where: { id: socse.id },
    data: { directorId: dirSocse.id, tpoId: testTpo.id }
  });

  const dirSoit = await upsertAdmin({
    name: "Dr. Kavita Sharma",
    email: "director.soit@rungta.org",
    password: "Director@123",
    role: "director",
    employeeId: "DIR-SOIT-01",
    phone: "+91 98000 20002",
    designation: "Director - School of Information Technology (SOIT)",
    qualification: "Ph.D. Information Systems",
    directorateId: soit.id,
    reportsTo: testTpo.id,
    createdBy: testTpo.id
  });
  await prisma.directorate.update({
    where: { id: soit.id },
    data: { directorId: dirSoit.id, tpoId: testTpo.id }
  });

  // Link existing FET Director Dr. Prateek Agrawal under TPO if present (do not touch his password!)
  const fetDirector = await prisma.admin.findUnique({ where: { email: "dr.prateek.agrawal@rungta.org" } });
  if (fetDirector) {
    await prisma.admin.update({
      where: { id: fetDirector.id },
      data: { directorateId: fet.id, reportsTo: testTpo.id }
    });
    await prisma.directorate.update({
      where: { id: fet.id },
      data: { directorId: fetDirector.id, tpoId: testTpo.id }
    });
  }

  console.log("Directors ready: SOCSE, SOIT, FET");

  // 5. Departments across all 3 Schools
  const deptSocseCse = await upsertDepartment({
    name: "Computer Science and Engineering",
    code: "COMPUTERSC",
    directorateId: socse.id,
    buildingBlock: "SOCSE Block A",
    floor: "2nd Floor",
    contactEmail: "dept.cse.socse@rungta.org",
    createdBy: dirSocse.id
  });

  const deptSocseAiml = await upsertDepartment({
    name: "Artificial Intelligence and Machine Learning",
    code: "ARTIFICIAL",
    directorateId: socse.id,
    buildingBlock: "SOCSE Block B",
    floor: "3rd Floor",
    contactEmail: "dept.aiml.socse@rungta.org",
    createdBy: dirSocse.id
  });

  const deptSoitIt = await upsertDepartment({
    name: "Information Technology",
    code: "IT",
    directorateId: soit.id,
    buildingBlock: "SOIT Tower",
    floor: "1st Floor",
    contactEmail: "dept.it.soit@rungta.org",
    createdBy: dirSoit.id
  });

  const deptFetAids = await upsertDepartment({
    name: "Artificial Intelligence & Data Science",
    code: "AI-DS",
    directorateId: fet.id,
    buildingBlock: "FET Block A",
    floor: "2nd Floor",
    contactEmail: "dept.aids.fet@rungta.org",
    createdBy: fetDirector?.id || testSuperAdmin.id
  });

  const deptFetCse = await upsertDepartment({
    name: "Computer Science & Engineering",
    code: "CSE",
    directorateId: fet.id,
    buildingBlock: "FET Block A",
    floor: "1st Floor",
    contactEmail: "dept.cse.fet@rungta.org",
    createdBy: fetDirector?.id || testSuperAdmin.id
  });

  // 6. HODs for every Department
  const hodSocseCse = await upsertAdmin({
    name: "Prof. Amitabh Tiwari",
    email: "hod.cse@rungta.org",
    password: "Hod@1234",
    role: "hod",
    employeeId: "HOD-CSE-01",
    phone: "+91 98000 30001",
    designation: "Head of Department - CSE (SOCSE)",
    qualification: "Ph.D. Computer Science",
    directorateId: socse.id,
    departmentId: deptSocseCse.id,
    reportsTo: dirSocse.id,
    createdBy: dirSocse.id
  });
  await prisma.department.update({ where: { id: deptSocseCse.id }, data: { hodId: hodSocseCse.id } });

  const hodSocseAiml = await upsertAdmin({
    name: "Prof. Sneha Deshmukh",
    email: "hod.aiml@rungta.org",
    password: "Hod@1234",
    role: "hod",
    employeeId: "HOD-AIML-01",
    phone: "+91 98000 30002",
    designation: "Head of Department - AI & ML (SOCSE)",
    qualification: "Ph.D. Machine Learning",
    directorateId: socse.id,
    departmentId: deptSocseAiml.id,
    reportsTo: dirSocse.id,
    createdBy: dirSocse.id
  });
  await prisma.department.update({ where: { id: deptSocseAiml.id }, data: { hodId: hodSocseAiml.id } });

  const hodSoitIt = await upsertAdmin({
    name: "Prof. Rohit Kulkarni",
    email: "hod.it@rungta.org",
    password: "Hod@1234",
    role: "hod",
    employeeId: "HOD-IT-01",
    phone: "+91 98000 30003",
    designation: "Head of Department - Information Technology (SOIT)",
    qualification: "M.Tech, Ph.D. Distributed Systems",
    directorateId: soit.id,
    departmentId: deptSoitIt.id,
    reportsTo: dirSoit.id,
    createdBy: dirSoit.id
  });
  await prisma.department.update({ where: { id: deptSoitIt.id }, data: { hodId: hodSoitIt.id } });

  const hodFetAids = await upsertAdmin({
    name: "Prof. Neha Gupta",
    email: "hod.aids@rungta.org",
    password: "Hod@1234",
    role: "hod",
    employeeId: "HOD-AIDS-01",
    phone: "+91 98000 30004",
    designation: "Head of Department - AI & DS (FET)",
    qualification: "Ph.D. Data Science",
    directorateId: fet.id,
    departmentId: deptFetAids.id,
    reportsTo: fetDirector?.id || testTpo.id,
    createdBy: fetDirector?.id || testSuperAdmin.id
  });
  await prisma.department.update({ where: { id: deptFetAids.id }, data: { hodId: hodFetAids.id } });

  const hodFetCse = await upsertAdmin({
    name: "Prof. Suresh Nair",
    email: "hod.fet.cse@rungta.org",
    password: "Hod@1234",
    role: "hod",
    employeeId: "HOD-FET-CSE-01",
    phone: "+91 98000 30005",
    designation: "Head of Department - CSE (FET)",
    qualification: "Ph.D. Software Engineering",
    directorateId: fet.id,
    departmentId: deptFetCse.id,
    reportsTo: fetDirector?.id || testTpo.id,
    createdBy: fetDirector?.id || testSuperAdmin.id
  });
  await prisma.department.update({ where: { id: deptFetCse.id }, data: { hodId: hodFetCse.id } });

  console.log("HODs ready for all 5 departments");

  // 7. Classrooms
  const roomSocseCse = await upsertClassroom({
    roomNumber: "SOCSE-301",
    name: "SOCSE Programming Studio",
    building: "SOCSE Block A",
    floor: "2nd Floor",
    type: "Computer Lab",
    capacity: 60,
    departmentId: deptSocseCse.id,
    directorateId: socse.id
  });

  const roomSocseAiml = await upsertClassroom({
    roomNumber: "SOCSE-401",
    name: "AI & Deep Learning Lab",
    building: "SOCSE Block B",
    floor: "3rd Floor",
    type: "Computer Lab",
    capacity: 60,
    departmentId: deptSocseAiml.id,
    directorateId: socse.id
  });

  const roomSoitIt = await upsertClassroom({
    roomNumber: "SOIT-201",
    name: "Cloud & Networks Lab",
    building: "SOIT Tower",
    floor: "1st Floor",
    type: "Computer Lab",
    capacity: 60,
    departmentId: deptSoitIt.id,
    directorateId: soit.id
  });

  const roomFetLab = await prisma.classroom.findUnique({ where: { roomNumber: "LAB-101" } });
  const roomFetHall = await prisma.classroom.findUnique({ where: { roomNumber: "ROOM-201" } });

  // 8. Sections across all Departments
  const secSocseCseA = await upsertSection({
    name: "SOCSE-CSE-A",
    departmentId: deptSocseCse.id,
    directorateId: socse.id,
    year: 2,
    semester: 3,
    primaryClassroomId: roomSocseCse.id,
    createdBy: hodSocseCse.id
  });

  const secSocseCseB = await upsertSection({
    name: "SOCSE-CSE-B",
    departmentId: deptSocseCse.id,
    directorateId: socse.id,
    year: 3,
    semester: 5,
    primaryClassroomId: roomSocseCse.id,
    createdBy: hodSocseCse.id
  });

  const secSocseAimlA = await upsertSection({
    name: "AIML-A",
    departmentId: deptSocseAiml.id,
    directorateId: socse.id,
    year: 2,
    semester: 3,
    primaryClassroomId: roomSocseAiml.id,
    createdBy: hodSocseAiml.id
  });

  const secSocseAimlG = await upsertSection({
    name: "G",
    departmentId: deptSocseAiml.id,
    directorateId: socse.id,
    year: 2,
    semester: 3,
    primaryClassroomId: roomSocseAiml.id,
    createdBy: hodSocseAiml.id
  });

  const secSoitItA = await upsertSection({
    name: "IT-A",
    departmentId: deptSoitIt.id,
    directorateId: soit.id,
    year: 2,
    semester: 3,
    primaryClassroomId: roomSoitIt.id,
    createdBy: hodSoitIt.id
  });

  const secFetAidsA = await upsertSection({
    name: "AIDS-A",
    departmentId: deptFetAids.id,
    directorateId: fet.id,
    year: 3,
    semester: 5,
    primaryClassroomId: roomFetHall?.id || null,
    createdBy: hodFetAids.id
  });

  const secFetCseA = await upsertSection({
    name: "CSE-A",
    departmentId: deptFetCse.id,
    directorateId: fet.id,
    year: 3,
    semester: 5,
    primaryClassroomId: roomFetLab?.id || null,
    createdBy: hodFetCse.id
  });

  const secFetCseB = await upsertSection({
    name: "CSE-B",
    departmentId: deptFetCse.id,
    directorateId: fet.id,
    year: 3,
    semester: 5,
    primaryClassroomId: roomFetHall?.id || null,
    createdBy: hodFetCse.id
  });

  // 9. Subjects
  const subDsa = await upsertSubject({
    name: "Data Structures & Algorithms",
    code: "CS301",
    credits: 4,
    semester: 3,
    type: "Theory",
    departmentId: deptSocseCse.id,
    createdBy: hodSocseCse.id
  });

  const subDbms = await upsertSubject({
    name: "Database Management Systems",
    code: "CS302",
    credits: 4,
    semester: 3,
    type: "Practical",
    departmentId: deptSocseCse.id,
    createdBy: hodSocseCse.id
  });

  const subMl = await upsertSubject({
    name: "Machine Learning Foundations",
    code: "AI301",
    credits: 4,
    semester: 3,
    type: "Theory",
    departmentId: deptSocseAiml.id,
    createdBy: hodSocseAiml.id
  });

  const subPy = await upsertSubject({
    name: "Python for Data Science",
    code: "AI302",
    credits: 3,
    semester: 3,
    type: "Practical",
    departmentId: deptSocseAiml.id,
    createdBy: hodSocseAiml.id
  });

  const subWeb = await upsertSubject({
    name: "Web Technologies & Cloud",
    code: "IT301",
    credits: 4,
    semester: 3,
    type: "Theory",
    departmentId: deptSoitIt.id,
    createdBy: hodSoitIt.id
  });

  const subCn = await upsertSubject({
    name: "Computer Networks",
    code: "IT302",
    credits: 4,
    semester: 3,
    type: "Theory",
    departmentId: deptSoitIt.id,
    createdBy: hodSoitIt.id
  });

  const subFetDs = await upsertSubject({
    name: "Applied Data Science",
    code: "FETAIDS501",
    credits: 4,
    semester: 5,
    type: "Theory",
    departmentId: deptFetAids.id,
    createdBy: hodFetAids.id
  });

  const subFetOs = await upsertSubject({
    name: "Operating Systems",
    code: "FETCS501",
    credits: 4,
    semester: 5,
    type: "Theory",
    departmentId: deptFetCse.id,
    createdBy: hodFetCse.id
  });

  // 10. Teachers (linked to HODs, Sections, Subjects, and Class Teacher roles)
  const tchSocseCse = await upsertAdmin({
    name: "Prof. Rahul Mishra",
    email: "teacher.cse@rungta.org",
    password: "Teacher@123",
    role: "teacher",
    employeeId: "TCH-CSE-01",
    phone: "+91 98000 40001",
    designation: "Assistant Professor - CSE",
    qualification: "M.Tech Computer Science",
    directorateId: socse.id,
    departmentId: deptSocseCse.id,
    assignedSections: [secSocseCseA.id, secSocseCseB.id],
    assignedSubjects: [subDsa.name, subDbms.name],
    reportsTo: hodSocseCse.id,
    createdBy: hodSocseCse.id
  });
  await prisma.section.update({ where: { id: secSocseCseA.id }, data: { classTeacherId: tchSocseCse.id } });
  await linkSectionTeacher(secSocseCseA.id, tchSocseCse.id);
  await linkSectionTeacher(secSocseCseB.id, tchSocseCse.id);

  const tchSocseAiml = await upsertAdmin({
    name: "Prof. Priya Joshi",
    email: "teacher.aiml@rungta.org",
    password: "Teacher@123",
    role: "teacher",
    employeeId: "TCH-AIML-01",
    phone: "+91 98000 40002",
    designation: "Assistant Professor - AI & ML",
    qualification: "M.Tech AI & Data Engineering",
    directorateId: socse.id,
    departmentId: deptSocseAiml.id,
    assignedSections: [secSocseAimlA.id, secSocseAimlG.id],
    assignedSubjects: [subMl.name, subPy.name],
    reportsTo: hodSocseAiml.id,
    createdBy: hodSocseAiml.id
  });
  await prisma.section.update({ where: { id: secSocseAimlA.id }, data: { classTeacherId: tchSocseAiml.id } });
  await linkSectionTeacher(secSocseAimlA.id, tchSocseAiml.id);
  await linkSectionTeacher(secSocseAimlG.id, tchSocseAiml.id);

  const tchSoitIt = await upsertAdmin({
    name: "Prof. Deepak Soni",
    email: "teacher.it@rungta.org",
    password: "Teacher@123",
    role: "teacher",
    employeeId: "TCH-IT-01",
    phone: "+91 98000 40003",
    designation: "Associate Professor - IT",
    qualification: "Ph.D. Cloud Security",
    directorateId: soit.id,
    departmentId: deptSoitIt.id,
    assignedSections: [secSoitItA.id],
    assignedSubjects: [subWeb.name, subCn.name],
    reportsTo: hodSoitIt.id,
    createdBy: hodSoitIt.id
  });
  await prisma.section.update({ where: { id: secSoitItA.id }, data: { classTeacherId: tchSoitIt.id } });
  await linkSectionTeacher(secSoitItA.id, tchSoitIt.id);

  const tchFetAids = await upsertAdmin({
    name: "Prof. Meera Patel",
    email: "teacher.aids@rungta.org",
    password: "Teacher@123",
    role: "teacher",
    employeeId: "TCH-AIDS-01",
    phone: "+91 98000 40004",
    designation: "Assistant Professor - AI & DS",
    qualification: "M.Tech Data Science",
    directorateId: fet.id,
    departmentId: deptFetAids.id,
    assignedSections: [secFetAidsA.id],
    assignedSubjects: [subFetDs.name],
    reportsTo: hodFetAids.id,
    createdBy: hodFetAids.id
  });
  await prisma.section.update({ where: { id: secFetAidsA.id }, data: { classTeacherId: tchFetAids.id } });
  await linkSectionTeacher(secFetAidsA.id, tchFetAids.id);

  const tchFetCse = await upsertAdmin({
    name: "Prof. Vivek Singhania",
    email: "teacher.fet.cse@rungta.org",
    password: "Teacher@123",
    role: "teacher",
    employeeId: "TCH-FET-CSE-01",
    phone: "+91 98000 40005",
    designation: "Assistant Professor - CSE (FET)",
    qualification: "M.Tech Systems Engineering",
    directorateId: fet.id,
    departmentId: deptFetCse.id,
    assignedSections: [secFetCseA.id, secFetCseB.id],
    assignedSubjects: [subFetOs.name],
    reportsTo: hodFetCse.id,
    createdBy: hodFetCse.id
  });
  await prisma.section.update({ where: { id: secFetCseA.id }, data: { classTeacherId: tchFetCse.id } });
  await linkSectionTeacher(secFetCseA.id, tchFetCse.id);
  await linkSectionTeacher(secFetCseB.id, tchFetCse.id);

  // 11. Timetable Slots for Teachers
  await upsertTimetableSlot({
    teacherId: tchSocseCse.id,
    sectionId: secSocseCseA.id,
    departmentId: deptSocseCse.id,
    subjectId: subDsa.id,
    subjectName: subDsa.name,
    classroomId: roomSocseCse.id,
    dayOfWeek: "Monday",
    timeSlot: "09:30 AM - 10:30 AM",
    semester: 3
  });
  await upsertTimetableSlot({
    teacherId: tchSocseAiml.id,
    sectionId: secSocseAimlA.id,
    departmentId: deptSocseAiml.id,
    subjectId: subMl.id,
    subjectName: subMl.name,
    classroomId: roomSocseAiml.id,
    dayOfWeek: "Tuesday",
    timeSlot: "10:30 AM - 11:30 AM",
    semester: 3
  });
  await upsertTimetableSlot({
    teacherId: tchSoitIt.id,
    sectionId: secSoitItA.id,
    departmentId: deptSoitIt.id,
    subjectId: subWeb.id,
    subjectName: subWeb.name,
    classroomId: roomSoitIt.id,
    dayOfWeek: "Wednesday",
    timeSlot: "11:30 AM - 12:30 PM",
    semester: 3
  });
  if (roomFetLab) {
    await upsertTimetableSlot({
      teacherId: tchFetCse.id,
      sectionId: secFetCseA.id,
      departmentId: deptFetCse.id,
      subjectId: subFetOs.id,
      subjectName: subFetOs.name,
      classroomId: roomFetLab.id,
      dayOfWeek: "Thursday",
      timeSlot: "02:00 PM - 03:00 PM",
      semester: 5
    });
  }
  if (roomFetHall) {
    await upsertTimetableSlot({
      teacherId: tchFetAids.id,
      sectionId: secFetAidsA.id,
      departmentId: deptFetAids.id,
      subjectId: subFetDs.id,
      subjectName: subFetDs.name,
      classroomId: roomFetHall.id,
      dayOfWeek: "Friday",
      timeSlot: "09:30 AM - 10:30 AM",
      semester: 5
    });
  }

  // 12. Test Students (linked cleanly to Sections so Teachers & Inspectors see Student Rosters!)
  await upsertStudent({
    name: "Aarav Kumar (Test Student)",
    email: "student.cse@rungta.org",
    studentId: "RU-26-TEST01",
    password: "Student@123",
    branch: deptSocseCse.name,
    section: secSocseCseA.name,
    sectionId: secSocseCseA.id,
    year: 2,
    leetcodeUsername: "aarav_cse_demo",
    githubUsername: "aarav-cse-demo",
    score: 420
  });

  await upsertStudent({
    name: "Diya Verma (Test Student)",
    email: "student.aiml@rungta.org",
    studentId: "RU-26-TEST02",
    password: "Student@123",
    branch: deptSocseAiml.name,
    section: secSocseAimlA.name,
    sectionId: secSocseAimlA.id,
    year: 2,
    leetcodeUsername: "diya_aiml_demo",
    githubUsername: "diya-aiml-demo",
    score: 380
  });

  await upsertStudent({
    name: "Karan Sahu (Test Student)",
    email: "student.it@rungta.org",
    studentId: "RU-26-TEST03",
    password: "Student@123",
    branch: deptSoitIt.name,
    section: secSoitItA.name,
    sectionId: secSoitItA.id,
    year: 2,
    leetcodeUsername: "karan_it_demo",
    githubUsername: "karan-it-demo",
    score: 310
  });

  await upsertStudent({
    name: "Riya Sharma (Test Student)",
    email: "student.aids@rungta.org",
    studentId: "RU-26-TEST04",
    password: "Student@123",
    branch: deptFetAids.name,
    section: secFetAidsA.name,
    sectionId: secFetAidsA.id,
    year: 3,
    leetcodeUsername: "riya_aids_demo",
    githubUsername: "riya-aids-demo",
    score: 465
  });

  // Also link existing Piyush Kumar Barnwal's sectionId to G if currently null
  await prisma.student.updateMany({
    where: {
      branch: deptSocseAiml.name,
      section: "G",
      sectionId: null
    },
    data: { sectionId: secSocseAimlG.id }
  });

  // 13. Sync accurate totalStudents count on all sections
  const allSections = await prisma.section.findMany();
  for (const sec of allSections) {
    const cnt = await prisma.student.count({
      where: {
        OR: [
          { sectionId: sec.id },
          { section: sec.name }
        ]
      }
    });
    await prisma.section.update({
      where: { id: sec.id },
      data: { totalStudents: cnt }
    });
  }

  console.log("=== Complete College Hierarchy Seeded Successfully! ===");
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
