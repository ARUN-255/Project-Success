package com.bronzera.mybus.bugreport;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService{

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;
    private final Environment env;
    private final String mailUsername;

    public EmailService(
        JavaMailSender mailSender,
        Environment env,
        @Value("${spring.mail.username:}") String mailUsername
    ){
        this.mailSender = mailSender;
        this.env = env;
        this.mailUsername = mailUsername;
    }

    public boolean send(String to, String subject, String body){
        if(to == null || to.isBlank()){
            log.warn("Skipping email: recipient address is blank");
            return false;
        }
        if(mailUsername == null || mailUsername.isBlank()){
            if(env.acceptsProfiles(Profiles.of("local"))){
                log.info("[LOCAL EMAIL] to={} subject={} body={}", to, subject, body);
            } else {
                log.warn("Skipping email to {}: spring.mail.username is not configured", to);
            }
            return false;
        }

        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setTo(to);
        msg.setSubject(subject);
        msg.setText(body);
        try{
            mailSender.send(msg);
            return true;
        }catch (MailException e){
            log.warn("Failed  to send email to {}: {}", to, e.getMessage());
            return false;
        }
    }
}