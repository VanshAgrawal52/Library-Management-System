const { v4: uuidv4 } = require('uuid');
const { User, Request } = require('../models');
const transporter = require('../controllers/mailControllers');
const { multerErrorHandler } = require('../config/fileStorage');

const submitRequest = async (req, res) => {
  try {
    const {
      email,
      documentTitle,
      authors,
      publicationName,
      publicationYear,
      volumeNo,
      issueNo,
      pageRange,
      sourceUrl,
      publisher
    } = req.body;

    const requiredFields = [
      email,
      documentTitle,
      authors,
      publicationName,
      publicationYear,
      volumeNo,
      sourceUrl,
      publisher
    ];
    if (requiredFields.some(field => !field)) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.email !== req.user.email) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    // Create request directly in the Request table with userId
    const request = await Request.create({
      userId: user.id,
      email,
      documentTitle,
      authors,
      publicationName,
      publicationYear,
      volumeNo,
      issueNo,
      pageRange,
      sourceUrl,
      publisher
    });

    // Fetch all admin users to send notification emails
    const admins = await User.findAll({ where: { role: 'admin' } });

    // Send email to all admins about the new request
    if (admins.length > 0) {
      const adminEmailPromises = admins.map(async (admin) => {
        const emailText = `Dear Admin,\n\nA new document request has been submitted.\n\nRequester Information:\nName: ${user.name}\nEmail: ${user.email}\nRoll No: ${user.rollNo}\nDepartment: ${user.department}\n\nRequest Details:\nDocument Title: ${documentTitle}\nAuthors: ${authors}\nPublication Name: ${publicationName}\nPublication Year: ${publicationYear}\nVolume No: ${volumeNo}\nIssue No: ${issueNo || 'N/A'}\nPage Range: ${pageRange || 'N/A'}\nPublisher: ${publisher}\nSource URL: ${sourceUrl}\n\nPlease review and process this request at your earliest convenience.\n\nThank you,\nIIT Jodhpur Central Library System`;

        const emailHtml = `
          <h2>New Document Request Submitted</h2>
          <p>Dear Admin,</p>
          <p>A new document request has been submitted by a user.</p>

          <h3>Requester Information:</h3>
          <ul>
            <li><strong>Name:</strong> ${user.name}</li>
            <li><strong>Email:</strong> ${user.email}</li>
            <li><strong>Roll No:</strong> ${user.rollNo}</li>
            <li><strong>Department:</strong> ${user.department}</li>
          </ul>

          <h3>Request Details:</h3>
          <ul>
            <li><strong>Document Title:</strong> ${documentTitle}</li>
            <li><strong>Authors:</strong> ${authors}</li>
            <li><strong>Publication Name:</strong> ${publicationName}</li>
            <li><strong>Publication Year:</strong> ${publicationYear}</li>
            <li><strong>Volume No:</strong> ${volumeNo}</li>
            <li><strong>Issue No:</strong> ${issueNo || 'N/A'}</li>
            <li><strong>Page Range:</strong> ${pageRange || 'N/A'}</li>
            <li><strong>Publisher:</strong> ${publisher}</li>
            <li><strong>Source URL:</strong> <a href="${sourceUrl}">${sourceUrl}</a></li>
          </ul>

          <p>Please review and process this request at your earliest convenience.</p>
          <p>Thank you,<br>IIT Jodhpur Central Library</p>
        `;

        const mailOptions = {
          from: process.env.EMAIL_USER,
          to: admin.email,
          subject: `New Document Request: ${documentTitle}`,
          text: emailText,
          html: emailHtml,
        };

        try {
          await transporter.sendMail(mailOptions);
          console.log(`Admin notification email sent to ${admin.email}`);
        } catch (emailError) {
          console.error(`Failed to send email to admin ${admin.email}:`, emailError);
        }
      });

      // Send all admin emails in parallel
      await Promise.allSettled(adminEmailPromises);
    }

    res.status(201).json({ message: 'Request submitted successfully', request });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

const fetchRequest = async (req, res) => {
  try {
    // Fetch requests for the current user directly from Request table
    const requests = await Request.findAll({
      where: { userId: req.user.id },
      order: [['createdAt', 'DESC']]
    });

    res.json(requests);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error fetching requests' });
  }
};

const fetchAllRequest = async (req, res) => {
  try {
    const requests = await Request.findAll({
      order: [['createdAt', 'DESC']],
      include: [{
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'rollNo', 'department']
      }]
    });
    res.json(requests);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateRequestStatus = async (req, res) => {
  const { id } = req.params;

  // Debug: Log req.body and req.file
  console.log('req.body:', req.body);
  console.log('req.file:', req.file);

  // Check if req.body is undefined or empty
  if (!req.body) {
    return res.status(400).json({ message: 'Request body is missing or undefined' });
  }

  const { status, rejectReason } = req.body;
  const validStatuses = ['processing', 'pending', 'accepted', 'rejected'];
  const validRejectionReasons = ['Already Subscribed', 'Available', 'Open Access', 'Not Available', 'Invalid Request'];

  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ message: 'Invalid or missing status value' });
  }

  if (status === 'rejected' && (!rejectReason || !validRejectionReasons.includes(rejectReason))) {
    return res.status(400).json({ message: 'Invalid or missing rejection reason' });
  }

  if (status === 'accepted' && !req.file) {
    return res.status(400).json({ message: 'PDF file is required for approval' });
  }

  try {
    const request = await Request.findByPk(id);
    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    request.status = status;
    if (status === 'rejected') {
      request.rejectReason = rejectReason;
      request.pdfFileId = null;
      request.pdfData = null;
      request.pdfFilename = null;
      request.pdfMimetype = null;
    } else if (status === 'accepted' && req.file) {
      // Save file to database
      if (req.file && req.file.buffer) {
        const fileId = uuidv4();
        request.pdfFileId = fileId;
        request.pdfData = req.file.buffer;
        request.pdfFilename = req.file.originalname;
        request.pdfMimetype = req.file.mimetype;
        request.rejectReason = null;
      } else {
        console.error('No file buffer available', req.file);
        return res.status(500).json({ message: 'Uploaded file could not be saved' });
      }
    } else {
      request.rejectReason = null;
      request.pdfFileId = null;
      request.pdfData = null;
      request.pdfFilename = null;
      request.pdfMimetype = null;
    }
    await request.save();

    // Find the user who owns this request
    const user = await User.findByPk(request.userId);
    if (!user) {
      return res.status(400).json({ message: 'User with this request not found' });
    }

    let emailText = `Dear User,\n\nYour document request for "${request.documentTitle}" has been updated to "${status}".`;
    let emailHtml = `
      <h2>Document Request Status Update</h2>
      <p>Dear User,</p>
      <p>Your document request for <strong>"${request.documentTitle}"</strong> has been updated to <strong>${status}</strong>.</p>
    `;

    if (status === 'rejected') {
      emailText += `\nReason: ${rejectReason}`;
      emailHtml += `<p>Reason: <strong>${rejectReason}</strong></p>`;
    } else if (status === 'accepted' && req.file) {
      emailText += `\nThe document has been uploaded and is available for download.`;
      emailHtml += `<p>The document has been uploaded and is available for download.</p>`;
    }

    emailText += `\n\nThank you,\nIIT Jodhpur Central Library Team`;
    emailHtml += `<p>Thank you,<br>IIT Jodhpur Central Library Team</p>`;

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: user.email,
      subject: `Document Request Status Update: ${request.documentTitle}`,
      text: emailText,
      html: emailHtml,
    };

    await transporter.sendMail(mailOptions);
    console.log(`Email sent to ${user.email} for request ${id}`);

    res.json({
      message: 'Request status updated successfully',
      request
    });
  } catch (error) {
    console.error('Error updating request status or sending email:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getFile = async (req, res) => {
  try {
    const fileId = req.params.fileId;

    // Find request with this file ID
    const request = await Request.findOne({
      where: { pdfFileId: fileId }
    });

    if (!request || !request.pdfData) {
      return res.status(404).json({ message: 'File not found' });
    }

    // Set headers for inline PDF viewing in browser
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `inline; filename="${request.pdfFilename || 'document.pdf'}"`);
    res.set('Content-Length', request.pdfData.length);
    res.set('Cache-Control', 'public, max-age=3600');
    res.set('Accept-Ranges', 'bytes');

    // Send the file data
    res.send(request.pdfData);
  } catch (error) {
    console.error('Error retrieving file:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

const updateInfo = async (req, res) => {
  try {
    const { requestId } = req.params;
    const {
      documentTitle,
      authors,
      publicationName,
      publisher,
      publicationYear,
      volumeNo,
      issueNo,
      pageRange,
      sourceUrl,
    } = req.body;

    // Validate requestId (should be a number for SQL)
    const id = parseInt(requestId, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: 'Invalid request ID' });
    }

    // Validate required fields
    if (
      !documentTitle ||
      !authors ||
      !publicationName ||
      !publisher ||
      !publicationYear ||
      !volumeNo ||
      !sourceUrl
    ) {
      return res.status(400).json({ message: 'All required fields must be provided' });
    }

    // Validate publicationYear
    const year = parseInt(publicationYear, 10);
    if (isNaN(year) || year < 1800 || year > new Date().getFullYear() + 1) {
      return res.status(400).json({ message: 'Invalid publication year' });
    }

    // Validate sourceUrl
    try {
      new URL(sourceUrl);
    } catch {
      return res.status(400).json({ message: 'Invalid source URL' });
    }

    // Find the request
    const request = await Request.findByPk(id);
    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    // Update the request
    request.documentTitle = documentTitle;
    request.authors = authors;
    request.publicationName = publicationName;
    request.publisher = publisher;
    request.publicationYear = year;
    request.volumeNo = volumeNo;
    request.issueNo = issueNo || null;
    request.pageRange = pageRange || null;
    request.sourceUrl = sourceUrl;

    await request.save();

    res.status(200).json({
      message: 'Request updated successfully',
      request,
    });
  } catch (error) {
    console.error('Error updating request:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  submitRequest,
  fetchRequest,
  updateInfo,
  fetchAllRequest,
  updateRequestStatus,
  getFile,
  multerErrorHandler
};
